# 1) Web: Svelte + Vite -> web/dist
FROM node:24-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

# 2) Servicio de voz/IA (FastAPI) que también sirve la web
FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 MODELS_DIR=/models WEB_DIR=/app/web/dist
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY server/ ./server/
COPY content/ ./content/
COPY --from=web /web/dist ./web/dist

# Usuario sin privilegios. El volumen /models debe pertenecerle: chown -R 10001:10001 (ver README)
RUN useradd -r -u 10001 app && mkdir -p /models && chown app:app /models
USER app

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8080/healthz',timeout=4).status==200 else 1)"
CMD ["uvicorn", "server.main:app", "--host", "0.0.0.0", "--port", "8080"]
