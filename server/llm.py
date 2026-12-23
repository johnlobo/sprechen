"""Tutor: OpenRouter por defecto y Ollama local de respaldo."""
import asyncio
import json
import re

import httpx

from . import config

_http = httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=10.0))


class LLMError(Exception):
    pass


async def stream_openrouter(messages, max_tokens=300, temperature=0.7):
    key = config.openrouter_key()
    if not key:
        raise LLMError("sin clave de OpenRouter")
    async with _http.stream("POST", "https://openrouter.ai/api/v1/chat/completions",
                            headers={"Authorization": f"Bearer {key}"},
                            json={"model": config.OPENROUTER_MODEL, "messages": messages, "stream": True,
                                  "max_tokens": max_tokens, "temperature": temperature,
                                  # Haiku 5.5 razona por defecto y se come max_tokens: respuesta vacía
                                  "reasoning": {"enabled": False}}) as r:
        if r.status_code != 200:
            raise LLMError(f"OpenRouter {r.status_code}: {(await r.aread()).decode()[:200]}")
        async for line in r.aiter_lines():
            if not line.startswith("data:"):
                continue
            payload = line[5:].strip()
            if payload == "[DONE]":
                break
            j = json.loads(payload)
            if j.get("error"):  # errores del proveedor con HTTP 200
                raise LLMError(f"OpenRouter: {json.dumps(j['error'])[:200]}")
            for c in j.get("choices", []):
                piece = c.get("delta", {}).get("content")
                if piece:
                    yield piece


async def stream_ollama(messages, max_tokens=200, temperature=0.7):
    async with _http.stream("POST", f"{config.OLLAMA_URL}/api/chat", timeout=300, json={
        "model": config.OLLAMA_MODEL, "messages": messages, "stream": True, "keep_alive": -1,
        "options": {"num_predict": max_tokens, "num_ctx": config.OLLAMA_CTX, "temperature": temperature},
    }) as r:
        if r.status_code != 200:
            raise LLMError(f"Ollama {r.status_code}: {(await r.aread()).decode()[:200]}")
        async for line in r.aiter_lines():
            if line:
                piece = json.loads(line).get("message", {}).get("content", "")
                if piece:
                    yield piece


async def stream_chat(messages, primary=None, fallback=None, timeout=None):
    """Genera eventos: primero {"engine": nombre[, "fallback_reason"]}, luego trozos de texto (str).

    Si el motor principal falla o no da el primer token a tiempo, pasa al de respaldo. Una vez
    empezada la respuesta no se cambia de motor (se oiría a medias)."""
    primary = primary or stream_openrouter
    fallback = fallback or stream_ollama
    timeout = config.FIRST_TOKEN_TIMEOUT if timeout is None else timeout
    reason = None
    agen = primary(messages)
    try:
        first = await asyncio.wait_for(agen.__anext__(), timeout)
    except StopAsyncIteration:
        reason = "respuesta vacía"
    except asyncio.TimeoutError:
        reason = f"sin respuesta en {timeout:g} s"
    except Exception as e:  # red, HTTP, clave
        reason = str(e)[:200]
    else:
        yield {"engine": "openrouter"}
        yield first
        async for piece in agen:
            yield piece
        return
    finally:
        if reason is not None:
            await agen.aclose()
    yield {"engine": "ollama", "fallback_reason": reason}
    got = False
    async for piece in fallback(messages):
        got = True
        yield piece
    if not got:
        raise LLMError("el tutor no respondió")


async def complete(messages, max_tokens=600) -> tuple[str, str]:
    """Respuesta completa (sin streaming) con el mismo respaldo. Devuelve (texto, motor).

    Solo la usan los correctores: temperatura baja para que las explicaciones no varíen."""
    text, engine = "", None
    async for ev in stream_chat(messages, primary=lambda m: stream_openrouter(m, max_tokens, 0.2),
                                fallback=lambda m: stream_ollama(m, max_tokens, 0.2), timeout=15):
        if isinstance(ev, dict):
            engine = ev["engine"]
        else:
            text += ev
    return text, engine


async def complete_cloud(messages, max_tokens=1500, temperature=0.7, timeout=45) -> str:
    """Respuesta completa solo con OpenRouter: para tareas que el modelo local no hace bien."""
    async def run():
        return "".join([p async for p in stream_openrouter(messages, max_tokens, temperature)])
    return await asyncio.wait_for(run(), timeout)


def parse_json(text: str) -> dict:
    """Extrae el primer objeto JSON del texto (los modelos a veces lo envuelven en ```)."""
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        raise LLMError("la corrección no vino en JSON")
    raw = m.group(0)
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return json.loads(_escape_inner_quotes(raw))


def _escape_inner_quotes(raw: str) -> str:
    """Escapa comillas dentro de los textos (p. ej. el verbo "gehen"): una comilla es de la
    estructura JSON solo si va tras { [ , : o antes de : , } ] (ignorando espacios)."""
    out = []
    for i, ch in enumerate(raw):
        if ch == '"' and (i == 0 or raw[i - 1] != "\\"):
            before = raw[:i].rstrip()[-1:]
            after = raw[i + 1:].lstrip()[:1]
            if before not in ("{", "[", ",", ":") and after not in (":", ",", "}", "]"):
                out.append('\\"')
                continue
        out.append(ch)
    return "".join(out)


async def warm_ollama():
    r = await _http.post(f"{config.OLLAMA_URL}/api/generate", timeout=300,
                         json={"model": config.OLLAMA_MODEL, "prompt": "Hallo", "stream": False,
                               "keep_alive": -1, "options": {"num_predict": 1, "num_ctx": config.OLLAMA_CTX}})
    r.raise_for_status()
