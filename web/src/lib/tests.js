// Intentos de los tests de paso de nivel en PocketBase (colección test_results: una fila por intento).
// state: el intento a medias ({order, pos, results}); finished=true cuando se termina.
import { pb } from './pb.js';

const col = () => pb.collection('test_results');

export async function attempts(user, test = null) {
  const f = test ? pb.filter('owner = {:u} && test = {:t}', { u: user.id, t: test }) : pb.filter('owner = {:u}', { u: user.id });
  return col().getFullList({ filter: f, sort: '-created' });
}

export async function saveAttempt(user, test, data, recId = null) {
  const body = { owner: user.id, test, ...data };
  return recId ? col().update(recId, body) : col().create(body);
}

// Resumen por test: si está aprobado y la mejor nota.
export function summary(list) {
  const out = new Map();
  for (const a of list) {
    if (!a.finished) continue;
    const s = out.get(a.test) ?? { passed: false, best: 0 };
    s.passed ||= a.passed;
    s.best = Math.max(s.best, a.score);
    out.set(a.test, s);
  }
  return out;
}
