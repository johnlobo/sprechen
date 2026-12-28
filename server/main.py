"""sprechen: servicio de voz e IA (sin estado) y la web compilada.

Rutas:
  GET  /config.json      URL de PocketBase para el navegador (no es secreto)
  GET  /healthz
  GET  /api/scenarios
  WS   /ws/stt           Vosk en streaming. 1er mensaje: {"token": ..., "frases"?: [las esperadas], "preciso"?: true}; luego PCM 16 kHz;
                         "end" al parar. Con preciso, el texto final es de TinyASR (Vosk de reserva)
  POST /api/tts          {text, speed} -> audio/wav (Piper)
  POST /api/escenario    {situacion, subnivel} -> ficha de una situación a medida (docs/escenarios.md)
  POST /api/chat         {scenario, correction_mode, messages, subnivel?, leccion+ejercicio? | ficha?} -> NDJSON en streaming
  POST /api/correct      {messages, leccion+ejercicio? | ficha?} -> {items, summary, engine, objetivos?}
  POST /api/responder    {leccion, ejercicio, texto} -> {responde, leida, corregida, explicacion}
  GET  /api/curso        subniveles, unidades y lecciones (sin el contenido de cada lección)
  GET  /api/lexico       diccionario completo
  GET  /api/gramatica    ?ids=a,b -> temas de gramática para el repaso, con su teoría y sus ejercicios
  GET  /api/lecciones/{id}
Todas las rutas /api y /ws exigen el token de PocketBase.
"""
import asyncio
import json
import re
import time
from contextlib import asynccontextmanager
from difflib import SequenceMatcher

from fastapi import Depends, FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles

from . import config, content, escenarios, llm, prompts, voice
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


# El contenido se valida al arrancar: si una lección está mal, el servicio no arranca.
CURSO = content.load()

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


@app.get("/api/curso")
async def curso(_uid: str = Depends(current_user)):
    return CURSO["subniveles"]


@app.get("/api/lexico")
async def lexico(_uid: str = Depends(current_user)):
    return list(CURSO["lexico"].values())


@app.get("/api/gramatica")
async def gramatica(ids: str = "", _uid: str = Depends(current_user)):
    topics = (content.grammar_topic(CURSO, k) for k in ids.split(",")[:40])
    return [t for t in topics if t]


@app.get("/api/tests/{test_id}")
async def get_test(test_id: str, _uid: str = Depends(current_user)):
    t = CURSO["tests"].get(test_id)
    if not t:
        raise HTTPException(404, "Test no encontrado")
    return t


@app.get("/api/nivelacion")
async def nivelacion(_uid: str = Depends(current_user)):
    if not CURSO.get("nivelacion"):
        raise HTTPException(404, "No hay test de nivel")
    return CURSO["nivelacion"]


@app.post("/api/evaluar")
async def evaluar(request: Request, _uid: str = Depends(current_user)):
    """Evalúa la redacción de un test: un punto por cada contenido pedido y uno más si se entiende."""
    body = await request.json()
    task = content.test_item(CURSO, str(body.get("test", "")), str(body.get("item", "")), "redaccion")
    if not task:
        raise HTTPException(404, "Tarea no encontrada")
    text = str(body.get("texto", "")).strip()[:3000]
    total = len(task["puntos"]) + 1
    if not text:
        return {"earned": 0, "total": total, "puntos": [{"id": p["id"], "cumplido": False} for p in task["puntos"]],
                "comprensible": False, "items": [], "summary": ""}
    data = None
    for attempt in (1, 2):
        try:
            out, _engine = await llm.complete(prompts.writing_messages(task, text), max_tokens=1200)
            data = llm.parse_json(out)
            break
        except Exception as e:
            print(f"evaluar (intento {attempt}): {type(e).__name__}: {e}", flush=True)
    if data is None:
        raise HTTPException(502, "No se pudo evaluar el texto")
    done = {str(p.get("id")): bool(p.get("cumplido")) for p in data.get("puntos") or [] if isinstance(p, dict)}
    puntos = [{"id": p["id"], "cumplido": done.get(p["id"], False)} for p in task["puntos"]]
    ok = bool(data.get("comprensible"))
    items = [{k: str(i.get(k, ""))[:500] for k in ("original", "corrected", "explanation")}
             for i in data.get("items", []) if isinstance(i, dict)][:5]
    return {"earned": sum(p["cumplido"] for p in puntos) + int(ok), "total": total, "puntos": puntos,
            "comprensible": ok, "items": items, "summary": str(data.get("summary", ""))[:1000]}


@app.get("/api/lecciones/{lesson_id}")
async def leccion(lesson_id: str, _uid: str = Depends(current_user)):
    l = CURSO["lecciones"].get(lesson_id)
    if not l:
        raise HTTPException(404, "Lección no encontrada")
    return l


def lesson_conversation(body: dict) -> dict | None:
    """Si la conversación es de una lección, su ejercicio (el prompt sale del contenido, no del navegador).
    Si es una situación a medida, su ficha validada con la misma forma."""
    if body.get("ficha") and not body.get("leccion"):
        try:
            return escenarios.as_lesson(body["ficha"], body.get("subnivel"))
        except ValueError as e:
            raise HTTPException(400, f"Situación no válida: {e}")
    if not body.get("leccion"):
        return None
    ex = content.conversation(CURSO, str(body["leccion"]), str(body.get("ejercicio", "")))
    if not ex:
        raise HTTPException(404, "Ejercicio no encontrado")
    return ex


@app.get("/api/scenarios")
async def scenarios():
    return [{"key": k, "title": v["title"], "description": v["description"]}
            for k, v in prompts.SCENARIOS.items()]


@app.post("/api/escenario")
async def escenario(request: Request, _uid: str = Depends(current_user)):
    """Convierte la situación que describe el alumno en una ficha para el tutor. No guarda nada."""
    body = await request.json()
    situacion = str(body.get("situacion", "")).strip()[:escenarios.MAX_SITUACION]
    if len(situacion) < 10:
        raise HTTPException(400, "Describe la situación con un poco más de detalle")
    sub = escenarios.subnivel(body.get("subnivel")) or "A1.2"
    for attempt in (1, 2):
        try:
            return escenarios.clean(llm.parse_json(await llm.complete_cloud(prompts.scenario_messages(situacion, sub))))
        except Exception as e:
            print(f"escenario (intento {attempt}): {type(e).__name__}: {e}", flush=True)
    raise HTTPException(502, "No se pudo preparar la situación. Inténtalo de nuevo.")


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
        hello = json.loads(first)
        await verify(hello.get("token"))
    except Exception:
        await ws.send_json({"type": "error", "message": "Sesión no válida"})
        await ws.close(code=4401)
        return
    rec = await asyncio.to_thread(voice.StreamingRecognizer, hello.get("frases"))
    pcm = bytearray() if hello.get("preciso") is True else None
    last = ""
    try:
        while True:
            msg = await ws.receive()
            if msg["type"] == "websocket.disconnect":
                return
            if msg.get("bytes"):
                if pcm is not None and len(pcm) <= config.MAX_PRECISE_SECONDS * 32000:
                    pcm += msg["bytes"]
                shown = await asyncio.to_thread(rec.feed, msg["bytes"])
                if shown != last:
                    last = shown
                    await ws.send_json({"type": "partial", "text": shown})
            elif msg.get("text") == "end":
                t0 = time.perf_counter()
                text = await asyncio.to_thread(rec.finish)
                engine = "vosk"
                if pcm is not None and (better := await voice.precise(bytes(pcm))):
                    text, engine = better, "tinyasr"
                await ws.send_json({"type": "final", "text": text, "engine": engine, "ms": ms_since(t0)})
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
    messages = prompts.chat_messages(body.get("scenario", "smalltalk"), mode, history, lesson_conversation(body),
                                     escenarios.subnivel(body.get("subnivel")))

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
    lesson = lesson_conversation(body)
    objectives = lesson["objetivos"] if lesson else None
    if not lines:
        return {"items": [], "summary": "", "engine": None,
                "objetivos": [{"id": o["id"], "cumplido": False} for o in objectives or []]}
    data = None
    for attempt in (1, 2):   # el modelo a veces devuelve JSON mal formado: se reintenta una vez
        try:
            text, engine = await llm.complete(prompts.correction_messages(lines, objectives), max_tokens=1200)
            data = llm.parse_json(text)
            break
        except Exception as e:
            print(f"correct (intento {attempt}): {type(e).__name__}: {e}", flush=True)
    if data is None:
        raise HTTPException(502, "No se pudieron generar las correcciones")
    items = [{k: str(i.get(k, ""))[:500] for k in ("original", "corrected", "explanation")}
             for i in data.get("items", []) if isinstance(i, dict)][:8]
    out = {"items": items, "summary": str(data.get("summary", ""))[:1000], "engine": engine}
    if objectives:
        done = {str(o.get("id")): bool(o.get("cumplido")) for o in data.get("objetivos") or [] if isinstance(o, dict)}
        out["objetivos"] = [{"id": o["id"], "cumplido": done.get(o["id"], False)} for o in objectives]
    return out


UMLAUTS = str.maketrans("äöü", "aou")
NUMBERS = """null . zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn
achtzehn neunzehn zwanzig""".split()


def same_words(a: str, b: str) -> bool:
    """Iguales sin mirar mayúsculas, puntuación ni diéresis (lo que el reconocimiento de voz no da bien)."""
    return re.findall(r"\w+", a.lower().translate(UMLAUTS)) == re.findall(r"\w+", b.lower().translate(UMLAUTS))


def only_longer(said: str, fixed: str) -> bool:
    """La corrección solo alarga una respuesta corta que ya estaba bien («In Madrid.» -> «Ich wohne in Madrid.») o añade
    «Uhr» a la hora. No si falta algo en medio («Ich müde» -> «Ich bin müde»)."""
    a, b = (re.findall(r"\w+", t.lower().translate(UMLAUTS)) for t in (said, fixed))
    if a == [w for w in b if w != "uhr"]:
        return True
    return 0 < len(a) <= 3 and any(b[i:i + len(a)] == a for i in range(len(b)))


def spell_numbers(text: str) -> str:
    """«Um 8.» -> «Um acht.»: las cifras las escribe el reconocimiento, no el alumno. El 1 no (ein, eine, eins…)."""
    return re.sub(r"(?<![\w.,:])([1-9]?\d)(?![\w%€]|[.,:]\d)",
                  lambda m: NUMBERS[int(m[1])] if int(m[1]) <= 20 and m[1] != "1" else m[1], text)


# Aquí un cambio nunca es «lo oyó mal»: es gramática (salvo que solo falte la diéresis)
GRAMMAR_WORDS = set("""ich du er sie es wir ihr der die das den dem des ein eine einen einem einer eines mein dein sein
kein keine keinen keinem keiner bin bist ist sind seid war waren habe hast hat haben habt hatte hatten""".split())
# Lo que un hispanohablante pronuncia igual (o casi) y el reconocimiento confunde
SOUNDS = [("sch", "s"), ("ch", "k"), ("ck", "k"), ("tz", "s"), ("ie", "i"), ("w", "b"), ("z", "s"), ("ß", "s"), ("c", "k"),
          ("g", "k"), ("d", "t"), ("v", "f"), ("h", "")]


def sounds_like(x: str, y: str) -> bool:
    """¿Es y lo que el alumno dijo, y x lo que oyó el micrófono? No, si el cambio parece gramatical."""
    x, y = (re.sub(r"\W", "", w.lower()).translate(UMLAUTS) for w in (x, y))
    if x == y:
        return True
    if not x or not y or x in GRAMMAR_WORDS or y in GRAMMAR_WORDS or (x[:2] == y[:2] == "ge"):
        return False
    same = next((i for i, (p, q) in enumerate(zip(x, y)) if p != q), min(len(x), len(y)))
    if same >= max(1, min(len(x), len(y)) - 2):     # solo cambia el final: es una terminación
        return False
    for a, b in SOUNDS:
        x, y = x.replace(a, b), y.replace(a, b)
    x, y = (re.sub(r"(.)\1", r"\1", w) for w in (x, y))
    if x != y and x.replace("e", "i") == y.replace("e", "i"):      # nehmt / nimmt: cambio de vocal del verbo
        return False
    return abs(len(x) - len(y)) <= 1 and SequenceMatcher(None, x, y).ratio() >= 0.75


def heard_as(text: str, fixed: str) -> str:
    """La respuesta con las palabras mal oídas («bone») cambiadas por las de la corrección («wohne»).
    Los errores de verdad se quedan: si el resultado es igual que la corrección, no había ninguno."""
    a, b = text.split(), fixed.split()
    key = [[re.sub(r"\W", "", w.lower()) for w in ws] for ws in (a, b)]
    out = []
    for op, i1, i2, j1, j2 in SequenceMatcher(None, *key, autojunk=False).get_opcodes():
        if op == "replace" and i2 - i1 == j2 - j1:
            out += [y if sounds_like(x, y) else x for x, y in zip(a[i1:i2], b[j1:j2])]
        else:
            out += a[i1:i2]
    return " ".join(out)


@app.post("/api/responder")
async def responder(request: Request, _uid: str = Depends(current_user)):
    """Evalúa una respuesta oral corta: si contesta a la pregunta y cómo se diría bien."""
    body = await request.json()
    ex = content.oral_question(CURSO, str(body.get("leccion", "")), str(body.get("ejercicio", "")))
    if not ex:
        raise HTTPException(404, "Ejercicio no encontrado")
    text = spell_numbers(str(body.get("texto", "")).strip()[:500])
    if not text:
        raise HTTPException(400, "Respuesta vacía")
    data = None
    for attempt in (1, 2):
        try:
            out, _engine = await llm.complete(prompts.answer_messages(ex, text), max_tokens=400)
            data = llm.parse_json(out)
            if not isinstance(data.get("responde"), bool):
                raise llm.LLMError("falta «responde»")
            break
        except Exception as e:
            data = None
            print(f"responder (intento {attempt}): {type(e).__name__}: {e}", flush=True)
    if data is None:
        raise HTTPException(502, "No se pudo corregir tu respuesta")
    fixed = str(data.get("corregida") or "").strip()[:500]
    said = heard_as(text, fixed) if fixed else text
    if not data["responde"] or same_words(fixed, said) or only_longer(said, fixed):
        fixed = ""
    note = str(data.get("explicacion") or "").strip()[:500]
    # Al modelo se le escapan mayúsculas y comas, que en una respuesta hablada no vienen a cuento: fuera esa frase
    note = " ".join(p for p in re.split(r"(?<=[.;])\s+", note) if not re.search(r"mayúscula|\bcomas?\b", p, re.I))
    return {"responde": data["responde"], "leida": said, "corregida": fixed, "explicacion": note if fixed or not data["responde"] else ""}


# La web compilada (SPA con rutas en el #, así que no hace falta reescribir rutas)
if config.WEB_DIR.is_dir():
    app.mount("/", StaticFiles(directory=config.WEB_DIR, html=True), name="web")
