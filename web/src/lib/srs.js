// Repaso espaciado de palabras (docs/ejercicios.md). Lógica pura: el calendario lo calcula FSRS (ts-fsrs)
// y aquí se decide qué toca hoy y cómo se pregunta.
import { fsrs, createEmptyCard, Rating } from 'ts-fsrs';
import { matches, normalize } from './check.js';
import { canSpeak } from './errors.js';

export const SESSION = 20;   // palabras por sesión
export const MAX_NEW = 10;   // palabras nuevas al día
export const MAX_NEW_ERRORS = 5;   // errores nuevos al día
export const MAX_NEW_GRAMMAR = 3;  // temas de gramática nuevos al día
const WRITE_AFTER = 2;       // aciertos seguidos para pasar de reconocer a escribir
const MAX_SEEN_DAYS = 7;     // mientras solo se reconoce, no se espera más que esto

// Sin pasos de minutos: una palabra fallada vuelve mañana (en la sesión se repite aparte, sin contar).
const scheduler = fsrs({ enable_short_term: false, enable_fuzz: true, maximum_interval: 365 });

// Día local «2026-12-22».
export function localDay(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Fecha de PocketBase («2026-12-22 10:00:00.000Z») o ISO.
const toDate = (s) => new Date(String(s).replace(' ', 'T'));

// Nuevo estado {card, racha} y fecha tras responder. cap: tope de días mientras una palabra solo se reconoce
// (la gramática no lo usa: siempre se practica con ejercicios).
export function grade(state, ok, now = new Date(), cap = true) {
  const { card } = scheduler.next(state?.card ?? createEmptyCard(now), now, ok ? Rating.Good : Rating.Again);
  const racha = ok ? (state?.racha ?? 0) + 1 : 0;
  if (cap && racha <= WRITE_AFTER) {
    const max = new Date(now);
    max.setDate(max.getDate() + MAX_SEEN_DAYS);
    if (card.due > max) { card.due = max; card.scheduled_days = MAX_SEEN_DAYS; }
  }
  return { state: { card: JSON.parse(JSON.stringify(card)), racha }, due: card.due.toISOString() };
}

// «zu (+ adjetivo)» se pregunta como «zu».
const clean = (de) => de.replace(/\s*\([^)]*\)/g, '').trim();
export const spoken = (w) => (w.art ? `${w.art} ` : '') + clean(w.de);

// Los errores del tutor (tienen `corrected`) se corrigen por escrito y, con dos aciertos seguidos, se dicen.
// Palabras: 'ver' (alemán -> ¿la sabías?) o 'escribir' (español -> alemán). Las frases con «…» no se pueden escribir.
export function modeFor(state, w) {
  const known = (state?.racha ?? 0) >= WRITE_AFTER;
  if (w.corrected) return known && canSpeak(w) ? 'decir' : 'corregir';
  return known && !w.de.includes('…') ? 'escribir' : 'ver';
}

export function checkWord(w, input) {
  const r = matches(input, [spoken(w)]);
  if (!r.ok && w.art) {
    const bare = normalize(input).replace(/^(der|die|das) /, '');
    if (bare === normalize(clean(w.de))) return { ok: false, note: normalize(input) === bare ? 'Falta el artículo.' : 'El artículo no es ese.' };
  }
  return r;
}

// Ids de palabras de las lecciones terminadas, sin repetir; primero las que no sabía en la lección.
export function learnedWords(subs, progress) {
  const all = [], unknown = [];
  for (const s of subs) for (const u of s.unidades) for (const l of u.lecciones) {
    const p = progress.get(l.id);
    if (!p?.completed) continue;
    all.push(...(l.vocabulario ?? []));
    unknown.push(...(p.unknown ?? []));
  }
  return [...new Set([...unknown, ...all])];
}

// ---- Gramática: un tema es una pantalla de teoría, con clave «gr:<lección>:<pantalla>»
export const isGrammar = (id) => id.startsWith('gr:');
const isError = (id) => id.startsWith('err:');

// Todos los temas del curso: [{id, gr, titulo, leccion, ejercicios}]
export const grammarTopics = (subs) => subs.flatMap((s) => s.unidades).flatMap((u) => u.lecciones).flatMap((l) =>
  (l.gramatica ?? []).map((t) => ({ id: `gr:${l.id}:${t.id}`, gr: true, titulo: t.titulo, leccion: l.id, ejercicios: t.ejercicios })));

// Ids de los temas de las lecciones terminadas; primero aquellos en los que falló algo en la lección.
export function learnedGrammar(topics, progress) {
  const done = topics.filter((t) => progress.get(t.leccion)?.completed);
  const failed = (t) => {
    const r = progress.get(t.leccion).results ?? {};
    return [`teoria:${t.id.split(':')[2]}`, ...t.ejercicios].some((k) => r[k] === false);
  };
  return [...done.filter(failed), ...done.filter((t) => !failed(t))].map((t) => t.id);
}

// Ejercicio que toca: cada vez el siguiente del tema, para no aprenderse la respuesta. n: veces que ya se ha repasado.
export const topicExercise = (topic, n = 0) => topic.ejercicios[n % topic.ejercicios.length];

// Cuántas cosas de cada tipo hay en una lista de ids.
export function countKinds(ids) {
  const gramatica = ids.filter(isGrammar).length, errores = ids.filter(isError).length;
  return { gramatica, errores, palabras: ids.length - gramatica - errores };
}

// Lo que toca hoy: primero lo pendiente (lo más atrasado antes), luego errores, gramática y palabras nuevas,
// cada uno hasta su tope diario. words: Map con todo lo repasable (palabras, errores y temas); errors y grammar: sus ids.
// rows: filas de reviews; freshToday: nuevas ya vistas hoy. Devuelve {due, fresh} con todos los ids.
export function dueToday(rows, learned, words, freshToday = 0, now = new Date(), errors = [], grammar = []) {
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  const seen = new Set(rows.map((r) => r.word));
  const due = rows.filter((r) => words.has(r.word) && !r.state?.off && toDate(r.due) <= end)
    .sort((a, b) => toDate(a.due) - toDate(b.due)).map((r) => r.word);
  const fresh = learned.filter((id) => words.has(id) && !seen.has(id)).slice(0, Math.max(0, MAX_NEW - freshToday));
  // Errores y temas nuevos: los que quedan del tope, descontando los empezados hoy.
  const freshOf = (ids, kind, max) => {
    const today = rows.filter((r) => kind(r.word) && !r.state?.off && r.created && localDay(toDate(r.created)) === localDay(now)).length;
    return ids.filter((id) => words.has(id) && !seen.has(id)).slice(0, Math.max(0, max - today));
  };
  return { due, fresh: [...freshOf(errors, isError, MAX_NEW_ERRORS), ...freshOf(grammar, isGrammar, MAX_NEW_GRAMMAR), ...fresh] };
}

export const session = ({ due, fresh }) => [...due, ...fresh].slice(0, SESSION);
