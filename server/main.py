"""sprechen: servicio de voz e IA (sin estado) y la web compilada.

Rutas:
  GET  /config.json      URL de PocketBase para el navegador (no es secreto)
  GET  /healthz
  GET  /api/scenarios
  WS   /ws/stt           Vosk en streaming. 1er mensaje: {"token": ...}; luego PCM 16 kHz; "end" al parar
  POST /api/tts          {text, speed} -> audio/wav (Piper)
  POST /api/chat         {scenario, correction_mode, messages} -> NDJSON en streaming
  POST /api/correct      {messages} -> {items, summary, engine}
Todas las rutas /api y /ws exigen el token de PocketBase.
"""
import asyncio
import json
import time
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles

from . import config, llm, prompts, voice
from .auth import current_user, verify



def ms_since(t0: float) -> float:
    return round((time.perf_counter() - t0) * 1000, 1)


async def preload():
    """Carga Piper, Vosk y el modelo de Ollama para que la primera frase no espere."""
    async def go():
        for name, fn in (("piper", voice.get_piper), ("vosk", voice.get_vosk)):
            t0 = time.perf_counter()
            try:
                await asyncio.to_thread(fn)
                print(f"precarga {name}: {ms_since(t0):.0f} ms", flush=True)
            except Exception as e:
                print(f"precarga {name} falló: {e}", flush=True)
        t0 = time.perf_counter()
        try:
            await llm.warm_ollama()
            print(f"precarga ollama: {ms_since(t0):.0f} ms", flush=True)
        except Exception as e:
            print(f"precarga ollama falló (solo afecta al respaldo): {e}", flush=True)
    return asyncio.create_task(go())


@asynccontextmanager
async def lifespan(_app):
    task = await preload()
    yield
    task.cancel()


app = FastAPI(title="sprechen", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)


@app.exception_handler(HTTPException)
async def http_exc(_, exc: HTTPException):
    return JSONResponse({"error": exc.detail}, status_code=exc.status_code)


@app.get("/config.json")
async def web_config():
    return {"pbUrl": config.PB_URL}


@app.get("/healthz")
async def healthz():
    return {"ok": True}


@app.get("/api/scenarios")
async def scenarios():
    return [{"key": k, "title": v["title"], "description": v["description"]}
            for k, v in prompts.SCENARIOS.items()]


def clean_history(raw) -> list[dict]:
    if not isinstance(raw, list) or len(raw) > config.MAX_MESSAGES:
        raise HTTPException(400, f"Se admiten como mucho {config.MAX_MESSAGES} mensajes")
    out = []
    for m in raw:
        role, text = m.get("role"), (m.get("content") or "").strip()
        if role not in ("user", "assistant") or not text:
            raise HTTPException(400, "Mensaje no válido")
        out.append({"role": role, "content": text[:config.MAX_CHARS]})
    return out


@app.websocket("/ws/stt")
async def ws_stt(ws: WebSocket):
    await ws.accept()
    try:
        first = await asyncio.wait_for(ws.receive_text(), 10)
        await verify(json.loads(first).get("token"))
    except Exception:
        await ws.send_json({"type": "error", "message": "Sesión no válida"})
        await ws.close(code=4401)
        return
    rec = await asyncio.to_thread(voice.StreamingRecognizer)
    last = ""
    try:
        while True:
            msg = await ws.receive()
            if msg["type"] == "websocket.disconnect":
                return
            if msg.get("bytes"):
                shown = await asyncio.to_thread(rec.feed, msg["bytes"])
                if shown != last:
                    last = shown
                    await ws.send_json({"type": "partial", "text": shown})
            elif msg.get("text") == "end":
                t0 = time.perf_counter()
                text = await asyncio.to_thread(rec.finish)
                await ws.send_json({"type": "final", "text": text, "ms": ms_since(t0)})
                await ws.close()
                return
    except WebSocketDisconnect:
        return


@app.post("/api/tts")
async def tts(request: Request, _uid: str = Depends(current_user)):
    body = await request.json()
    text = (body.get("text") or "").strip()[:config.MAX_TTS_CHARS]
    if not text:
        raise HTTPException(400, "Texto vacío")
    speed = min(2.0, max(0.7, float(body.get("speed") or 1.4)))
    wav = await asyncio.to_thread(voice.tts_wav, text, speed)
    return Response(wav, media_type="audio/wav")


@app.post("/api/chat")
async def chat(request: Request, _uid: str = Depends(current_user)):
    body = await request.json()
    history = clean_history(body.get("messages") or [])
    mode = body.get("correction_mode") if body.get("correction_mode") in ("end", "inline") else "end"
    messages = prompts.chat_messages(body.get("scenario", "smalltalk"), mode, history)

    async def gen():
        t0 = time.perf_counter()
        first = None
        try:
            async for ev in llm.stream_chat(messages):
                if isinstance(ev, dict):
                    yield json.dumps({"type": "engine", **ev}) + "\n"
                    continue
                if first is None:
                    first = ms_since(t0)
                yield json.dumps({"type": "delta", "text": ev}) + "\n"
            yield json.dumps({"type": "done", "first_token_ms": first, "total_ms": ms_since(t0)}) + "\n"
        except Exception as e:
            print(f"chat: {type(e).__name__}: {e}", flush=True)
            yield json.dumps({"type": "error", "message": "El tutor no pudo responder. Inténtalo de nuevo."}) + "\n"

    return StreamingResponse(gen(), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.post("/api/correct")
async def correct(request: Request, _uid: str = Depends(current_user)):
    body = await request.json()
    lines = [m["content"] for m in clean_history(body.get("messages") or []) if m["role"] == "user"]
    if not lines:
        return {"items": [], "summary": "", "engine": None}
    data = None
    for attempt in (1, 2):   # el modelo a veces devuelve JSON mal formado: se reintenta una vez
        try:
            text, engine = await llm.complete(prompts.correction_messages(lines), max_tokens=1200)
            data = llm.parse_json(text)
            break
        except Exception as e:
            print(f"correct (intento {attempt}): {type(e).__name__}: {e}", flush=True)
    if data is None:
        raise HTTPException(502, "No se pudieron generar las correcciones")
    items = [{k: str(i.get(k, ""))[:500] for k in ("original", "corrected", "explanation")}
             for i in data.get("items", []) if isinstance(i, dict)][:8]
    return {"items": items, "summary": str(data.get("summary", ""))[:1000], "engine": engine}


# La web compilada (SPA con rutas en el #, así que no hace falta reescribir rutas)
if config.WEB_DIR.is_dir():
    app.mount("/", StaticFiles(directory=config.WEB_DIR, html=True), name="web")
