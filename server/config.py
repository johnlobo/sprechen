"""Configuración por variables de entorno. Las claves se leen de ficheros en SECRETS_DIR."""
import os
from pathlib import Path

PB_URL = os.getenv("PB_URL", "https://sprechen.apps.vps1.digitalpartners.es").rstrip("/")
MODELS = Path(os.getenv("MODELS_DIR", "/models"))
SECRETS = Path(os.getenv("SECRETS_DIR", "/secrets"))
WEB_DIR = Path(os.getenv("WEB_DIR", Path(__file__).resolve().parent.parent / "web" / "dist"))

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://sprechen-ollama:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")
# Siempre el mismo contexto: si una petición pide otro, Ollama recarga el modelo (~6 s).
OLLAMA_CTX = 4096
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "anthropic/claude-haiku-5.5")
# Si OpenRouter no da el primer token en este tiempo, se usa Ollama.
FIRST_TOKEN_TIMEOUT = float(os.getenv("FIRST_TOKEN_TIMEOUT", "6"))

PIPER_VOICE = os.getenv("PIPER_VOICE", "de_DE-thorsten-medium")
VOSK_MODEL = os.getenv("VOSK_MODEL", "vosk-model-small-de-0.15")

# Límites de entrada (protegen el servicio y el coste de la IA)
MAX_MESSAGES = 60
MAX_CHARS = 2000
MAX_TTS_CHARS = 600


def secret(name: str) -> str | None:
    p = SECRETS / name
    if p.is_file():
        return p.read_text().strip() or None
    return None
