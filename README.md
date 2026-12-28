# sprechen

Tutor de conversación por voz para practicar alemán de trabajo (nivel A1–A2), sobre
[LoboBase](https://github.com/johnlobo/LoboBase).

- **Login y datos:** app `sprechen` de LoboBase (PocketBase + Rauthy, grupo `sprechen-users`).
- **Servicio de voz/IA** (`server/`, FastAPI, sin estado): transcripción con Vosk en streaming
  (y TinyASR en las respuestas orales cortas, si hay `TINYASR_URL`),
  voz con Piper y tutor con OpenRouter (Claude Haiku 5.5), Gemini si falla y Ollama local como último recurso. Sirve también la web.
- **Web** (`web/`, Svelte + Vite): PWA con escenarios, conversación por voz, correcciones e historial.

Diseño y mediciones de latencia: `doc/sprechen-diseno.md` y `doc/sprechen.md` en la carpeta de
infraestructura del servidor.

## Estructura

| Ruta | Qué es |
|---|---|
| `server/main.py` | Rutas: `/config.json`, `/ws/stt`, `/api/tts`, `/api/chat`, `/api/correct`, web |
| `server/auth.py` | Valida el token de PocketBase (`auth-refresh`) con caché corta |
| `server/llm.py` | OpenRouter → Gemini → Ollama: pasa al siguiente si falla o tarda en dar el primer token |
| `server/prompts.py` | Escenarios, reglas del tutor y prompt de correcciones |
| `server/voice.py` | Vosk (streaming), TinyASR (al terminar) y Piper |
| `web/src/lib/` | Login por redirección, micrófono → WebSocket, reproducción en orden |
| `web/src/views/` | Inicio, conversación, historial, ajustes |
| `pb/colecciones.json` | Esquema de la app (`conversations`, `messages`, `settings`, `lesson_progress`, `test_results`, `reviews`, `review_days`, `oral_errors`); se aplica con `lobo.py` |
| `compose.yml` | Despliegue en el servidor |

## Desarrollo

```sh
# Servicio (necesita PB_URL y, para el tutor, OPENROUTER_API_KEY y, opcional, GEMINI_API_KEY)
MODELS_DIR=./models OLLAMA_URL=http://localhost:11434 \
  uvicorn server.main:app --port 8080
# Web con recarga en caliente (redirige /api y /ws a :8080)
cd web && npm install && npm run dev
```

Pruebas: `python -m pytest -q` y `cd web && npm test`.

## Esquema de datos

```sh
cp .env.example .env   # y rellena LOBOBASE_KEY (el .env no se sube a git)
set -a; . ./.env; set +a
python3 lobo.py aplicar pb/colecciones.json
python3 lobo.py retornos https://sprechen.vps1.digitalpartners.es/   # SUSTITUYE la lista: revisar antes con lobo.py app
python3 lobo.py grupo sprechen-users
```

Cada usuario solo ve lo suyo: todas las reglas comprueban `owner = @request.auth.id`.

## Despliegue

Publicar una release en GitHub construye la imagen y ejecuta `~/bin/deploy-app sprechen` en el servidor.
Antes, crear `~/docker/sprechen/.env` (chmod 600) a partir de `.env.server.example`.
El contenedor corre con el usuario `ubuntu` (1000); la primera vez, el volumen de modelos debe pertenecerle: `docker run --rm -v sprechen_models:/m alpine chown -R 1000:1000 /m`.
