"""Pistas para Vosk (frases esperadas en los ejercicios de repetir)."""
import json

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
