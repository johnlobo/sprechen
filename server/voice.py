"""Voz local: Vosk (STT en streaming) y Piper (TTS). Los modelos se descargan al volumen la primera vez."""
import asyncio
import io
import json
import re
import urllib.request
import wave
import zipfile

import httpx

from . import config

_vosk = None
_piper = None
PIPER_BASE = "https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/thorsten/medium/"


def get_vosk():
    global _vosk
    if _vosk is None:
        import vosk
        vosk.SetLogLevel(-1)
        d = config.MODELS / "vosk"
        d.mkdir(parents=True, exist_ok=True)
        if not (d / config.VOSK_MODEL).is_dir():
            z = d / "m.zip"
            urllib.request.urlretrieve(f"https://alphacephei.com/vosk/models/{config.VOSK_MODEL}.zip", z)
            zipfile.ZipFile(z).extractall(d)
            z.unlink()
        _vosk = vosk.Model(str(d / config.VOSK_MODEL))
    return _vosk


def hint_grammar(phrases, known) -> str | None:
    """Gramática de Vosk con las frases esperadas (más [unk] para lo demás), o None si no hay pistas.
    Con acento español marcado, saber la frase pasa del 30 % al 98 % de palabras acertadas (docs/ejercicios.md).
    known(palabra) -> bool: las que no están en el modelo se parten por el guion o se quitan."""
    out = []
    for p in (phrases if isinstance(phrases, list) else [])[:4]:
        words = []
        for w in re.findall(r"[a-zäöüß]+(?:-[a-zäöüß]+)*", str(p)[:300].lower()):
            words += [x for x in ([w] if known(w) else w.split("-")) if known(x)]
        if words and " ".join(words) not in out:
            out.append(" ".join(words))
    return json.dumps(out + ["[unk]"], ensure_ascii=False) if out else None


class StreamingRecognizer:
    """Acumula los tramos que Vosk cierra en cada pausa y da parciales mientras se habla."""

    def __init__(self, phrases=None):
        import vosk
        model = get_vosk()
        grammar = hint_grammar(phrases, lambda w: model.vosk_model_find_word(w) >= 0) if phrases else None
        self.rec = vosk.KaldiRecognizer(model, 16000, grammar) if grammar else vosk.KaldiRecognizer(model, 16000)
        self.segs: list[str] = []

    def feed(self, pcm: bytes) -> str:
        """Procesa PCM 16 kHz mono int16 y devuelve el texto visible hasta ahora."""
        if self.rec.AcceptWaveform(pcm):
            seg = json.loads(self.rec.Result()).get("text", "")
            if seg:
                self.segs.append(seg)
            partial = ""
        else:
            partial = json.loads(self.rec.PartialResult()).get("partial", "")
        return self._clean(self.segs + ([partial] if partial else []))

    def finish(self) -> str:
        tail = json.loads(self.rec.FinalResult()).get("text", "")
        if tail:
            self.segs.append(tail)
        return self._clean(self.segs)

    @staticmethod
    def _clean(parts) -> str:
        """Une los tramos; lo que no encaja con las frases esperadas ([unk]) se ve como «…»."""
        return re.sub(r"(…)( …)+", r"\1", " ".join(parts).replace("[unk]", "…")).strip()


def pcm_wav(pcm: bytes) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(pcm)
    return buf.getvalue()


async def precise(pcm: bytes) -> str:
    """Transcribe con TinyASR la grabación completa (PCM 16 kHz mono int16). "" si no se puede: entonces vale Vosk."""
    if not config.TINYASR_URL or not pcm or len(pcm) > config.MAX_PRECISE_SECONDS * 32000:
        return ""
    try:
        async with asyncio.timeout(config.TINYASR_TIMEOUT):
            async with httpx.AsyncClient(timeout=None) as http:
                r = await http.post(f"{config.TINYASR_URL}/v1/audio/transcriptions", data={"language": "de"},
                                    files={"file": ("voz.wav", pcm_wav(pcm), "audio/wav")})
        r.raise_for_status()
        return str(r.json().get("text") or "").strip()
    except Exception as e:
        print(f"tinyasr: {type(e).__name__}: {e}; se usa Vosk", flush=True)
        return ""


def _piper_files():
    d = config.MODELS / "piper"
    d.mkdir(parents=True, exist_ok=True)
    onnx = d / f"{config.PIPER_VOICE}.onnx"
    cfg = d / f"{config.PIPER_VOICE}.onnx.json"
    for f in (onnx, cfg):
        if not f.exists():
            tmp = f.with_suffix(f.suffix + ".part")
            urllib.request.urlretrieve(PIPER_BASE + f.name, tmp)
            tmp.rename(f)
    return onnx, cfg


def get_piper():
    global _piper
    if _piper is None:
        from piper import PiperVoice
        onnx, cfg = _piper_files()
        _piper = PiperVoice.load(str(onnx), config_path=str(cfg))
    return _piper


def tts_wav(text: str, speed: float = 1.4) -> bytes:
    """speed > 1 = más lento (length_scale de Piper)."""
    from piper import SynthesisConfig
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        get_piper().synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=speed))
    return buf.getvalue()
