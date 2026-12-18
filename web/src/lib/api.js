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

export async function tts(text, speed) {
  const r = await fetch('api/tts', { method: 'POST', headers: headers(), body: JSON.stringify({ text, speed }) });
  return (await check(r)).arrayBuffer();
}

export async function correct(messages) {
  const r = await fetch('api/correct', { method: 'POST', headers: headers(), body: JSON.stringify({ messages }) });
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
