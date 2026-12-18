"""Voz local: Vosk (STT en streaming) y Piper (TTS). Los modelos se descargan al volumen la primera vez."""
import io
import json
import urllib.request
import wave
import zipfile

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


class StreamingRecognizer:
    """Acumula los tramos que Vosk cierra en cada pausa y da parciales mientras se habla."""

    def __init__(self):
        import vosk
        self.rec = vosk.KaldiRecognizer(get_vosk(), 16000)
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
        return " ".join(self.segs + ([partial] if partial else []))

    def finish(self) -> str:
        tail = json.loads(self.rec.FinalResult()).get("text", "")
        if tail:
            self.segs.append(tail)
        return " ".join(self.segs).strip()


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


def tts_wav(text: str, speed: float = 1.2) -> bytes:
    """speed > 1 = más lento (length_scale de Piper)."""
    from piper import SynthesisConfig
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        get_piper().synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=speed))
    return buf.getvalue()
