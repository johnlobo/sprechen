// PocketBase de la app (LoboBase) y login OIDC por redirección de página completa.
// No se usa authWithOAuth2() del SDK: necesita una ventana emergente y SSE (/api/realtime), que
// algunas redes corporativas bloquean (pasó con crtrainer). Este flujo solo usa peticiones normales.
// La URL de retorno (la propia página) debe estar en los retornos del cliente de Rauthy (lobo.py retornos).
import PocketBase from 'pocketbase';

export let pb = null;
const RETURN_URL = location.origin + location.pathname;

export async function initPb() {
  const cfg = await fetch('config.json').then((r) => r.json());
  pb = new PocketBase(cfg.pbUrl);
  const loginError = await completeLogin();
  if (pb.authStore.isValid) {
    try { await pb.collection('users').authRefresh(); } catch { pb.authStore.clear(); }
  }
  return loginError;
}

export async function login() {
  const methods = await pb.collection('users').listAuthMethods();
  const prov = methods.oauth2?.providers?.find((p) => p.name === 'oidc');
  if (!prov) throw new Error('El login no está disponible');
  sessionStorage.setItem('oidc', JSON.stringify({ state: prov.state, verifier: prov.codeVerifier }));
  location.assign(prov.authURL + encodeURIComponent(RETURN_URL));
}

// Al volver de Rauthy (?code=...&state=...) canjea el código por la sesión de PocketBase.
async function completeLogin() {
  const q = new URLSearchParams(location.search);
  if (!q.has('code') && !q.has('error')) return null;
  const saved = JSON.parse(sessionStorage.getItem('oidc') || 'null');
  sessionStorage.removeItem('oidc');
  history.replaceState(null, '', location.pathname + location.hash);
  try {
    if (q.has('error')) throw new Error(q.get('error_description') || q.get('error'));
    if (!saved || saved.state !== q.get('state')) throw new Error('Respuesta de login no válida, inténtalo de nuevo');
    await pb.collection('users').authWithOAuth2Code('oidc', q.get('code'), saved.verifier, RETURN_URL);
    return null;
  } catch (e) {
    return e?.message || String(e);
  }
}

export function logout() {
  pb.authStore.clear();
}
