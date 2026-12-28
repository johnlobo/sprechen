"""Pistas para Vosk (frases esperadas en los ejercicios de repetir)."""
import json

import httpx
import pytest

from server import config
from server.voice import StreamingRecognizer, hint_grammar


def test_hint_grammar():
    known = {"ich", "schreibe", "eine", "e", "mail", "größe"}.__contains__
    g = json.loads(hint_grammar(["Ich schreibe eine E-Mail, Sofía!", "Größe?"], known))
    assert g == ["ich schreibe eine e mail", "größe", "[unk]"]
    assert hint_grammar(["Xyz"], known) is None
    for bad in (None, [], "ich", {"a": 1}):
        assert hint_grammar(bad, known) is None
    assert len(json.loads(hint_grammar([f"ich {'eine ' * i}" for i in range(9)], known))) == 5


def test_clean_unk():
    assert StreamingRecognizer._clean(["[unk] [unk] wo ist", "[unk]"]) == "… wo ist …"


class FakeRec:
    def __init__(self, phrases=None):
        pass

    def feed(self, pcm):
        return "ich mochte"

    def finish(self):
        return "ich mochte kaffee"


def _stt(monkeypatch, hello, answer):
    """Una sesión de /ws/stt con Vosk y TinyASR simulados. Devuelve el mensaje final y lo que recibió TinyASR."""
    from fastapi.testclient import TestClient
    from server import main, voice
    got = []

    async def verify(_token):
        return "u1"

    def handler(req):
        got.append(req.read())
        if isinstance(answer, Exception):
            raise answer
        return httpx.Response(200, json={"text": answer})
    real = httpx.AsyncClient
    monkeypatch.setattr(voice.httpx, "AsyncClient", lambda **_kw: real(transport=httpx.MockTransport(handler)))
    monkeypatch.setattr(main, "verify", verify)
    monkeypatch.setattr(voice, "StreamingRecognizer", FakeRec)
    monkeypatch.setattr(config, "TINYASR_URL", "http://tinyasr")
    with TestClient(main.app).websocket_connect("/ws/stt") as ws:
        ws.send_json({"token": "t", **hello})
        ws.send_bytes(b"\x01\x02" * 1600)
        assert ws.receive_json() == {"type": "partial", "text": "ich mochte"}
        ws.send_text("end")
        return ws.receive_json(), got


def test_stt_preciso(monkeypatch):
    r, got = _stt(monkeypatch, {"preciso": True}, " Ich möchte Kaffee. ")
    assert (r["text"], r["engine"]) == ("Ich möchte Kaffee.", "tinyasr")
    assert b"RIFF" in got[0] and b"\x01\x02" * 1600 in got[0] and b"de" in got[0]


@pytest.mark.parametrize("answer", ["", httpx.ConnectError("caído")])
def test_stt_preciso_reserva_vosk(monkeypatch, answer):
    r, got = _stt(monkeypatch, {"preciso": True}, answer)
    assert (r["text"], r["engine"], len(got)) == ("ich mochte kaffee", "vosk", 1)


def test_stt_normal_no_usa_tinyasr(monkeypatch):
    r, got = _stt(monkeypatch, {"frases": ["Ich möchte Kaffee"]}, "otra cosa")
    assert r["engine"] == "vosk" and got == []
