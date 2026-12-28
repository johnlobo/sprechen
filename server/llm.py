"""Tutor: OpenRouter por defecto, Gemini si falla y Ollama local como último recurso."""
import asyncio
import json
import re

import httpx

from . import config

_http = httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=10.0))


class LLMError(Exception):
    pass


async def _stream_openai(name, url, key, body):
    """Streaming con la API de tipo OpenAI, que hablan tanto OpenRouter como Gemini."""
    if not key:
        raise LLMError(f"sin clave de {name}")
    async with _http.stream("POST", url, headers={"Authorization": f"Bearer {key}"}, json={**body, "stream": True}) as r:
        if r.status_code != 200:
            raise LLMError(f"{name} {r.status_code}: {(await r.aread()).decode()[:200]}")
        async for line in r.aiter_lines():
            if not line.startswith("data:"):
                continue
            payload = line[5:].strip()
            if payload == "[DONE]":
                break
            j = json.loads(payload)
            if j.get("error"):  # errores del proveedor con HTTP 200
                raise LLMError(f"{name}: {json.dumps(j['error'])[:200]}")
            for c in j.get("choices", []):
                piece = c.get("delta", {}).get("content")
                if piece:
                    yield piece


def stream_openrouter(messages, max_tokens=300, temperature=0.7):
    return _stream_openai("OpenRouter", "https://openrouter.ai/api/v1/chat/completions", config.openrouter_key(),
                          {"model": config.OPENROUTER_MODEL, "messages": messages,
                           "max_tokens": max_tokens, "temperature": temperature,
                           # Haiku 5.5 razona por defecto y se come max_tokens: respuesta vacía
                           "reasoning": {"enabled": False}})


def stream_gemini(messages, max_tokens=300, temperature=0.7):
    return _stream_openai("Gemini", "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
                          config.gemini_key(),
                          {"model": config.GEMINI_MODEL, "messages": messages, "max_tokens": max_tokens,
                           "temperature": temperature, "reasoning_effort": "none"})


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


async def stream_chat(messages, primary=None, second=None, fallback=None, timeout=None):
    """Genera eventos: primero {"engine": nombre[, "fallback_reason"]}, luego trozos de texto (str).

    Orden: OpenRouter, Gemini y Ollama. Si un motor de la nube falla o no da el primer token a tiempo,
    se pasa al siguiente. Una vez empezada la respuesta no se cambia de motor (se oiría a medias)."""
    timeout = config.FIRST_TOKEN_TIMEOUT if timeout is None else timeout
    reasons = []
    for engine, stream in (("openrouter", primary or stream_openrouter), ("gemini", second or stream_gemini)):
        agen = stream(messages)
        try:
            first = await asyncio.wait_for(agen.__anext__(), timeout)
        except StopAsyncIteration:
            reasons.append(f"{engine}: respuesta vacía")
        except asyncio.TimeoutError:
            reasons.append(f"{engine}: sin respuesta en {timeout:g} s")
        except Exception as e:  # red, HTTP, clave
            reasons.append(f"{engine}: {str(e)[:200]}")
        else:
            yield {"engine": engine, **({"fallback_reason": "; ".join(reasons)} if reasons else {})}
            yield first
            async for piece in agen:
                yield piece
            return
        await agen.aclose()
    yield {"engine": "ollama", "fallback_reason": "; ".join(reasons)}
    got = False
    async for piece in (fallback or stream_ollama)(messages):
        got = True
        yield piece
    if not got:
        raise LLMError("el tutor no respondió")


async def complete(messages, max_tokens=600) -> tuple[str, str]:
    """Respuesta completa (sin streaming) con los mismos respaldos. Devuelve (texto, motor).

    Solo la usan los correctores: temperatura baja para que las explicaciones no varíen."""
    text, engine = "", None
    async for ev in stream_chat(messages, primary=lambda m: stream_openrouter(m, max_tokens, 0.2),
                                second=lambda m: stream_gemini(m, max_tokens, 0.2),
                                fallback=lambda m: stream_ollama(m, max_tokens, 0.2), timeout=15):
        if isinstance(ev, dict):
            engine = ev["engine"]
        else:
            text += ev
    return text, engine


async def complete_cloud(messages, max_tokens=1500, temperature=0.7, timeout=45) -> str:
    """Respuesta completa solo con OpenRouter o Gemini: para tareas que el modelo local no hace bien."""
    async def run(stream):
        return "".join([p async for p in stream(messages, max_tokens, temperature)])
    try:
        text = await asyncio.wait_for(run(stream_openrouter), timeout)
        if text.strip():
            return text
        reason = "respuesta vacía"
    except Exception as e:
        reason = f"{type(e).__name__}: {e}"
    print(f"OpenRouter falló, se prueba Gemini: {reason}", flush=True)
    return await asyncio.wait_for(run(stream_gemini), timeout)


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
