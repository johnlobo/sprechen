// Lógica del test de paso de nivel (pura, sin Svelte ni red, para poder probarla).
import { parseGaps, matches } from './check.js';
import { shuffle } from './plan.js';

export const SECTIONS = ['horen', 'lesen', 'schreiben', 'sprechen'];
export const SECTION_NAMES = { horen: 'Oír', lesen: 'Leer', schreiben: 'Escribir', sprechen: 'Hablar' };

// Todos los items del test por id, con su sección.
export function itemsById(test) {
  const m = new Map();
  for (const s of SECTIONS) for (const g of test.secciones[s].grupos) for (const it of g.items) m.set(it.id, { ...it, section: s });
  return m;
}

// Un intento: de cada grupo, `elegir` items al azar, sección a sección. Devuelve los ids en orden.
export function sample(test, rand = Math.random) {
  const out = [];
  for (const s of SECTIONS) for (const g of test.secciones[s].grupos) out.push(...shuffle(g.items, rand).slice(0, g.elegir).map((it) => it.id));
  return out;
}

// Puntos de un item corregido en el navegador. answers: índices/booleanos (preguntas) o textos (huecos).
export function scoreAuto(item, answers) {
  if (item.tipo === 'huecos') {
    const gaps = parseGaps(item.texto).filter((p) => 'gap' in p);
    return { earned: gaps.filter((g, i) => matches(answers[i] ?? '', g.answers).ok).length, total: gaps.length };
  }
  const qs = item.tipo === 'elegir' ? [{ correcta: item.correcta }] : item.preguntas;
  return { earned: qs.filter((q, i) => answers[i] === q.correcta).length, total: qs.length };
}

// Nota por sección (0-100) y veredicto: aprobado con `total` de media y ninguna sección por debajo de `minimo`.
export function verdict(results, byId, aprobado = { total: 60, minimo: 40 }) {
  const acc = Object.fromEntries(SECTIONS.map((s) => [s, { earned: 0, total: 0 }]));
  for (const [id, r] of Object.entries(results)) {
    const s = byId.get(id)?.section;
    if (!s) continue;
    acc[s].earned += r.earned;
    acc[s].total += r.total;
  }
  const sections = Object.fromEntries(SECTIONS.map((s) => [s, acc[s].total ? Math.round((100 * acc[s].earned) / acc[s].total) : 0]));
  const score = Math.round(SECTIONS.reduce((a, s) => a + sections[s], 0) / SECTIONS.length);
  const passed = score >= aprobado.total && SECTIONS.every((s) => sections[s] >= aprobado.minimo);
  return { sections, score, passed };
}

// Unidades que conviene repasar: las de los items con menos del 60 % de los puntos.
export function weakTopics(results, byId) {
  const t = new Map();
  for (const [id, r] of Object.entries(results)) {
    const tema = byId.get(id)?.tema;
    if (!tema || !r.total) continue;
    const a = t.get(tema) ?? { earned: 0, total: 0 };
    a.earned += r.earned; a.total += r.total;
    t.set(tema, a);
  }
  return [...t].filter(([, a]) => a.earned / a.total < 0.6).map(([tema]) => tema).sort();
}

// ---- Test inicial de nivel (adaptativo)
export const LEVELS = ['a1.1', 'a1.2', 'a2.1', 'a2.2', 'b1.1', 'b1.2'];

// Items de un bloque para este intento: `elegir` al azar de cada grupo.
export function sampleBlock(block, rand = Math.random) {
  return block.grupos.flatMap((g) => shuffle(g.items, rand).slice(0, g.elegir));
}

// ¿Se aprueba el bloque? results: [{earned, total}]
export function blockPassed(results, umbral) {
  const e = results.reduce((a, r) => a + r.earned, 0);
  const t = results.reduce((a, r) => a + r.total, 0);
  return t > 0 && e / t >= umbral;
}

// Subnivel desbloqueado por los tests de nivel terminados: el índice más alto en LEVELS (-1 si ninguno).
export function placedIndex(attempts) {
  return Math.max(-1, ...attempts.filter((a) => a.test === 'nivelacion' && a.finished)
    .map((a) => LEVELS.indexOf(a.sections?.nivel)));
}
