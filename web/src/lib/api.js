// Llamadas al servicio de voz/IA. Todas llevan el token de PocketBase.
import { pb } from './pb.js';

function headers() {
  return { Authorization: pb.authStore.token, 'Content-Type': 'application/json' };
}

async function check(r) {
  if (r.ok) return r;
  let msg = `Error ${r.status}`;
  try { msg = (await r.json()).error || msg; } catch { /* sin JSON */ }
  throw new Error(msg);
}

export async function scenarios() {
  return (await check(await fetch('api/scenarios'))).json();
}

const get = async (path) => (await check(await fetch(path, { headers: headers() }))).json();
export const gramatica = (ids) => get('api/gramatica?ids=' + ids.map(encodeURIComponent).join(','));
let lexCache = null;
export const curso = () => get('api/curso');
export const leccion = (id) => get('api/lecciones/' + encodeURIComponent(id));
export const lexico = () => (lexCache ??= get('api/lexico').catch((e) => { lexCache = null; throw e; }));

export async function tts(text, speed) {
  const r = await fetch('api/tts', { method: 'POST', headers: headers(), body: JSON.stringify({ text, speed }) });
  return (await check(r)).arrayBuffer();
}

// extra: {leccion, ejercicio} de una lección o {ficha, subnivel} de una situación a medida (devuelve también los objetivos)
export async function correct(messages, extra = {}) {
  const r = await fetch('api/correct', { method: 'POST', headers: headers(), body: JSON.stringify({ messages, ...extra }) });
  return (await check(r)).json();
}

// Respuesta del tutor en streaming: genera eventos {type: engine|delta|done|error, ...}
export async function* chat(body) {
  const r = await check(await fetch('api/chat', { method: 'POST', headers: headers(), body: JSON.stringify(body) }));
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (line) yield JSON.parse(line);
    }
  }
}

// Respuesta oral corta: {leccion, ejercicio, texto} -> {responde, corregida, explicacion}
export async function responder(body) {
  const r = await fetch('api/responder', { method: 'POST', headers: headers(), body: JSON.stringify(body) });
  return (await check(r)).json();
}

// Situación a medida: {situacion, subnivel} -> ficha {titulo, descripcion, rol_tutor, objetivos, expresiones}
export async function escenario(body) {
  const r = await fetch('api/escenario', { method: 'POST', headers: headers(), body: JSON.stringify(body) });
  return (await check(r)).json();
}

// Tests de paso de nivel
export const test = (id) => get('api/tests/' + encodeURIComponent(id));
export async function evaluar(body) {
  const r = await fetch('api/evaluar', { method: 'POST', headers: headers(), body: JSON.stringify(body) });
  return (await check(r)).json();
}
export const nivelacion = () => get('api/nivelacion');
