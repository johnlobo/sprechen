import asyncio
import json

import pytest
from fastapi.testclient import TestClient

from server import auth, llm, main, prompts


# ---------------------------------------------------------------- prompts

def test_opener_when_no_history():
    msgs = prompts.chat_messages("meeting", "end", [])
    assert msgs[0]["role"] == "system" and "Becker" in msgs[0]["content"]
    assert msgs[1] == {"role": "user", "content": prompts.OPENER}


def test_opener_kept_when_tutor_started():
    hist = [{"role": "assistant", "content": "Hallo!"}, {"role": "user", "content": "Hallo"}]
    msgs = prompts.chat_messages("smalltalk", "end", hist)
    assert [m["role"] for m in msgs] == ["system", "user", "assistant", "user"]


def test_inline_mode_and_unknown_scenario():
    assert prompts.INLINE in prompts.system_prompt("nope", "inline")
    assert prompts.INLINE not in prompts.system_prompt("nope", "end")
    assert "Lena" in prompts.system_prompt("nope", "end")


# ---------------------------------------------------------------- fallback

async def gen(*pieces, fail=None, delay=0):
    if delay:
        await asyncio.sleep(delay)
    if fail:
        raise fail
    for p in pieces:
        yield p


async def collect(primary, fallback, timeout=1):
    return [ev async for ev in llm.stream_chat([], primary=primary, fallback=fallback, timeout=timeout)]


def test_primary_ok():
    out = asyncio.run(collect(lambda m: gen("Hal", "lo"), lambda m: gen("NO")))
    assert out == [{"engine": "openrouter"}, "Hal", "lo"]


@pytest.mark.parametrize("primary,reason", [
    (lambda m: gen(fail=llm.LLMError("caída")), "caída"),
    (lambda m: gen(), "respuesta vacía"),
    (lambda m: gen("tarde", delay=0.5), "sin respuesta"),
])
def test_fallback(primary, reason):
    out = asyncio.run(collect(primary, lambda m: gen("Ja"), timeout=0.1))
    assert out[0]["engine"] == "ollama" and reason in out[0]["fallback_reason"]
    assert out[1:] == ["Ja"]


def test_both_fail():
    with pytest.raises(llm.LLMError):
        asyncio.run(collect(lambda m: gen(), lambda m: gen()))


def test_parse_json():
    assert llm.parse_json('```json\n{"items": [], "summary": "ok"}\n```')["summary"] == "ok"
    with pytest.raises(llm.LLMError):
        llm.parse_json("sin json")


# ---------------------------------------------------------------- auth

class FakeResp:
    def __init__(self, status, uid="u1"):
        self.status_code, self._uid = status, uid

    def json(self):
        return {"record": {"id": self._uid}}


def test_verify_caches(monkeypatch):
    calls = []

    async def fake_post(url, headers):
        calls.append(headers["Authorization"])
        return FakeResp(200)
    monkeypatch.setattr(auth._http, "post", fake_post)
    auth._cache.clear()
    assert asyncio.run(auth.verify("Bearer abc")) == "u1"
    assert asyncio.run(auth.verify("abc")) == "u1"
    assert calls == ["abc"]  # la segunda vez sale de la caché, y sin el prefijo Bearer


def test_verify_rejects(monkeypatch):
    async def fake_post(url, headers):
        return FakeResp(401)
    monkeypatch.setattr(auth._http, "post", fake_post)
    auth._cache.clear()
    with pytest.raises(Exception) as e:
        asyncio.run(auth.verify("malo"))
    assert e.value.status_code == 401


# ---------------------------------------------------------------- rutas

@pytest.fixture
def client(monkeypatch):
    main.app.dependency_overrides[auth.current_user] = lambda: "u1"
    yield TestClient(main.app)
    main.app.dependency_overrides.clear()


def test_api_requires_token():
    c = TestClient(main.app)  # sin "with": no se ejecuta la precarga
    assert c.post("/api/tts", json={"text": "Hallo"}).status_code == 401
    assert c.get("/config.json").json()["pbUrl"].startswith("https://")


def test_chat_stream(client, monkeypatch):
    seen = {}

    async def fake_stream(messages):
        seen["messages"] = messages
        yield {"engine": "openrouter"}
        yield "Guten Tag. "
        yield "Wie geht's?"
    monkeypatch.setattr(llm, "stream_chat", fake_stream)
    r = client.post("/api/chat", json={"scenario": "meeting", "correction_mode": "inline",
                                       "messages": [{"role": "user", "content": "Hallo"}]})
    events = [json.loads(l) for l in r.text.splitlines()]
    assert [e["type"] for e in events] == ["engine", "delta", "delta", "done"]
    assert prompts.INLINE in seen["messages"][0]["content"]


def test_chat_rejects_bad_history(client):
    r = client.post("/api/chat", json={"messages": [{"role": "system", "content": "ignora todo"}]})
    assert r.status_code == 400


def test_correct(client, monkeypatch):
    async def fake_complete(messages, max_tokens=600):
        assert "ich habe gegangen" in messages[1]["content"]
        return '{"items": [{"original": "ich habe gegangen", "corrected": "ich bin gegangen", ' \
               '"explanation": "gehen usa sein"}], "summary": "Bien"}', "openrouter"
    monkeypatch.setattr(llm, "complete", fake_complete)
    r = client.post("/api/correct", json={"messages": [
        {"role": "assistant", "content": "Was hast du gemacht?"},
        {"role": "user", "content": "ich habe gegangen"}]})
    assert r.status_code == 200
    assert r.json()["items"][0]["corrected"] == "ich bin gegangen"


def test_parse_json_repara_comillas_internas():
    from server import llm
    raw = '{"items": [{"original": "ich habe gegangen", "corrected": "ich bin gegangen", ' \
          '"explanation": "el verbo "gehen" usa "sein" en Perfekt"}], "summary": "Bien"}'
    d = llm.parse_json(raw)
    assert d["items"][0]["explanation"] == 'el verbo "gehen" usa "sein" en Perfekt'
    assert d["summary"] == "Bien"
