"""Configuración por variables de entorno (en el servidor, desde ~/docker/sprechen/.env)."""
import os
from pathlib import Path

PB_URL = os.getenv("PB_URL", "https://sprechen.apps.vps1.digitalpartners.es").rstrip("/")
MODELS = Path(os.getenv("MODELS_DIR", "/models"))
CONTENT_DIR = Path(os.getenv("CONTENT_DIR", Path(__file__).resolve().parent.parent / "content"))
WEB_DIR = Path(os.getenv("WEB_DIR", Path(__file__).resolve().parent.parent / "web" / "dist"))

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://sprechen-ollama:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")
# Siempre el mismo contexto: si una petición pide otro, Ollama recarga el modelo (~6 s).
OLLAMA_CTX = 4096
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "anthropic/claude-haiku-5.5")
# Segunda opción si OpenRouter falla (sin GEMINI_API_KEY se salta)
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
# Si un motor de la nube no da el primer token en este tiempo, se pasa al siguiente.
FIRST_TOKEN_TIMEOUT = float(os.getenv("FIRST_TOKEN_TIMEOUT", "6"))

PIPER_VOICE = os.getenv("PIPER_VOICE", "de_DE-thorsten-medium")
VOSK_MODEL = os.getenv("VOSK_MODEL", "vosk-model-small-de-0.15")

# TinyASR (servicio local, API como la de OpenAI): entiende mejor el acento que Vosk, pero solo al terminar de hablar.
# Vacío = no se usa. Si falla o tarda más de TINYASR_TIMEOUT segundos, vale lo que oyó Vosk.
TINYASR_URL = os.getenv("TINYASR_URL", "").rstrip("/")
TINYASR_TIMEOUT = float(os.getenv("TINYASR_TIMEOUT", "10"))
MAX_PRECISE_SECONDS = 60

# Límites de entrada (protegen el servicio y el coste de la IA)
MAX_MESSAGES = 60
MAX_CHARS = 2000
MAX_TTS_CHARS = 600


def openrouter_key() -> str | None:
    return os.getenv("OPENROUTER_API_KEY", "").strip() or None


def gemini_key() -> str | None:
    return os.getenv("GEMINI_API_KEY", "").strip() or None
