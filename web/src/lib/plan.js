// Plan de una lección: la lista ordenada de pasos que ve el alumno (docs/ejercicios.md).
// Es puro (sin Svelte ni red) para poder probarlo y para guardarlo/reanudarlo por claves.

import { audioSentences, audioPlan } from './audio.js';

const STEPS = ['vocabulario', 'gramatica', 'lectura', 'hablar', 'conversacion'];

// Mezcla los ejercicios para que no salgan dos del mismo tipo seguidos si se puede (reparto por turnos).
export function interleave(exs, rand = Math.random) {
  const groups = new Map();
  for (const ex of exs) (groups.get(ex.tipo) ?? groups.set(ex.tipo, []).get(ex.tipo)).push(ex);
  const queues = [...groups.values()].sort(() => rand() - 0.5);
  const out = [];
  let last = null;
  while (out.length < exs.length) {
    // el grupo con más pendientes que no sea del tipo anterior
    const cand = queues.filter((q) => q.length).sort((a, b) => b.length - a.length);
    const q = cand.find((c) => c[0].tipo !== last) ?? cand[0];
    const ex = q.shift();
    out.push(ex);
    last = ex.tipo;
  }
  return out;
}

// Todos los pasos posibles de la lección, por clave.
export function allItems(lesson) {
  const map = new Map();
  for (const step of STEPS) {
    const exs = lesson.pasos[step] ?? [];
    if (step === 'gramatica') for (const t of theory(lesson)) map.set(`teoria:${t.id}`, { step, kind: 'teoria', key: `teoria:${t.id}`, t });
    if (step === 'hablar') audioSentences(lesson).forEach((s, i) => {
      for (const kind of ['oir', 'decir']) map.set(`${kind}:${i}`, { step: 'audio', kind, s, key: `${kind}:${i}` });
    });
    exs.forEach((ex, i) => {
      const key = ex.id ?? `${step}-${i}`;
      map.set(key, { step, kind: ex.tipo, ex, key });
      map.set(key + '#r', { step: 'repaso', kind: ex.tipo, ex, key: key + '#r', retry: key });
      if (isTable(ex)) map.set('parejas', { step, kind: 'parejas', key: 'parejas' });
    });
  }
  return map;
}

// Orden inicial (claves): vocabulario, explicación, gramática mezclada, lectura, oír y hablar, responder, conversación.
export function initialOrder(lesson, rand = Math.random) {
  const keys = [];
  const key = (step, ex, i) => ex.id ?? `${step}-${i}`;
  for (const step of STEPS) {
    const exs = (lesson.pasos[step] ?? []).map((ex, i) => ({ ...ex, _k: key(step, ex, i) }));
    if (step === 'gramatica') for (const t of theory(lesson)) keys.push(`teoria:${t.id}`);
    if (step === 'hablar') keys.push(...audioPlan(audioSentences(lesson), 3, rand));
    for (const ex of step === 'gramatica' ? interleave(exs, rand) : exs) {
      keys.push(ex._k);
      if (isTable(ex)) keys.push('parejas');   // tras la tabla de vocabulario, el juego de parejas
    }
  }
  return keys;
}

// Antes de la conversación, repite una vez los ejercicios fallados (las tarjetas no: tienen su propio repaso;
// el audio y las respuestas orales tampoco: se pueden repetir en el momento).
export function addRetries(order, pos, results, items) {
  const next = items.get(order[pos]);
  if (next?.kind !== 'conversacion') return order;
  const failed = order.slice(0, pos).filter((k) => results[k] === false && !k.endsWith('#r')
    && !['tarjeta', 'parejas', 'teoria', 'oir', 'decir', 'responder'].includes(items.get(k)?.kind) && !order.includes(k + '#r'));
  if (!failed.length) return order;
  return [...order.slice(0, pos), ...failed.map((k) => k + '#r'), ...order.slice(pos)];
}

// Puntos: 10 por acierto y 5 más por cada acierto en racha de 3 o más.
export function points(streak) {
  return 10 + (streak >= 3 ? 5 : 0);
}

const theory = (lesson) => lesson.gramatica?.teoria ?? [];

// La tarjeta de-es se muestra como tabla de vocabulario.
const isTable = (ex) => ex.tipo === 'tarjeta' && ex.modo === 'de-es';

// Reparte en rondas de como mucho n, lo más iguales posible (18 en 5 -> 5, 5, 4, 4).
export function rounds(list, n) {
  const k = Math.ceil(list.length / n);
  const out = [];
  let i = 0;
  for (let g = 0; g < k; g++) {
    const size = Math.floor(list.length / k) + (g < list.length % k ? 1 : 0);
    out.push(list.slice(i, i + size));
    i += size;
  }
  return out;
}

export const shuffle = (a, rand = Math.random) => a.map((v) => [rand(), v]).sort((x, y) => x[0] - y[0]).map(([, v]) => v);

// Orden en que se muestran las opciones de una pregunta: índices barajados (en el YAML la correcta suele ir la
// primera). Las de verdadero/falso no se barajan.
export const optionOrder = (q, rand = Math.random) => (q.tipo === 'vf' ? [true, false] : shuffle((q.opciones ?? []).map((_, i) => i), rand));

// Pregunta con los huecos resueltos; «habe … bin» rellena dos huecos seguidos.
export function fillBlanks(q, answer) {
  const n = (q.match(/_{2,}/g) ?? []).length;
  const parts = n > 1 ? answer.split(/\s*…\s*/) : [answer];
  return q.replace(/_{2,}/g, () => parts.shift() ?? '…');
}

// Ejercicios que necesitan micrófono: «Ahora no puedo hablar» se salta todos los que queden.
export const needsMic = (item) => ['decir', 'responder'].includes(item?.kind);

// La ronda de escribir solo lleva las palabras que no sabía en la tabla; si no hay ninguna, se salta.
export const skipWriting = (item, unknown) => item?.kind === 'tarjeta' && item.ex.modo === 'es-de' && !unknown.length;
