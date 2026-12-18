"""Comprueba el token de PocketBase que manda el navegador.

El servicio no guarda usuarios: pregunta a PocketBase (auth-refresh) y cachea la respuesta
unos minutos para no hacerlo en cada frase. El acceso por grupo lo decide Rauthy al hacer login.
"""
import hashlib
import time

import httpx
from fastapi import Header, HTTPException

from . import config

CACHE_SECONDS = 120
_cache: dict[str, tuple[str, float]] = {}
_http = httpx.AsyncClient(timeout=10.0)


def _key(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def verify(token: str | None) -> str:
    """Devuelve el id del usuario o lanza 401."""
    if token and token.lower().startswith("bearer "):
        token = token[7:]
    if not token:
        raise HTTPException(401, "Falta la sesión")
    k, now = _key(token), time.monotonic()
    hit = _cache.get(k)
    if hit and hit[1] > now:
        return hit[0]
    try:
        r = await _http.post(f"{config.PB_URL}/api/collections/users/auth-refresh",
                             headers={"Authorization": token})
    except httpx.HTTPError:
        raise HTTPException(503, "No se puede comprobar la sesión ahora mismo")
    if r.status_code != 200:
        raise HTTPException(401, "Sesión no válida o caducada")
    uid = r.json()["record"]["id"]
    if len(_cache) > 1000:  # limpieza sencilla
        for kk in [kk for kk, (_, exp) in _cache.items() if exp <= now]:
            _cache.pop(kk, None)
    _cache[k] = (uid, now + CACHE_SECONDS)
    return uid


async def current_user(authorization: str | None = Header(None)) -> str:
    return await verify(authorization)
