// Repaso espaciado de palabras (docs/ejercicios.md). Lógica pura: el calendario lo calcula FSRS (ts-fsrs)
// y aquí se decide qué toca hoy y cómo se pregunta.
import { fsrs, createEmptyCard, Rating } from 'ts-fsrs';
import { matches, normalize } from './check.js';
import { canSpeak } from './errors.js';

export const SESSION = 20;   // palabras por sesión
export const MAX_NEW = 10;   // palabras nuevas al día
export const MAX_NEW_ERRORS = 5;   // errores nuevos al día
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

// Nuevo estado {card, racha} y fecha de la palabra tras responder.
export function grade(state, ok, now = new Date()) {
  const { card } = scheduler.next(state?.card ?? createEmptyCard(now), now, ok ? Rating.Good : Rating.Again);
  const racha = ok ? (state?.racha ?? 0) + 1 : 0;
  if (racha <= WRITE_AFTER) {
    const cap = new Date(now);
    cap.setDate(cap.getDate() + MAX_SEEN_DAYS);
    if (card.due > cap) { card.due = cap; card.scheduled_days = MAX_SEEN_DAYS; }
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

// Lo que toca hoy: primero lo pendiente (lo más atrasado antes), luego errores nuevos y palabras nuevas,
// cada uno hasta su tope diario. words: Map con todo lo repasable (palabras y errores); errors: ids de errores.
// rows: filas de reviews; freshToday: nuevas ya vistas hoy. Devuelve {due, fresh} con todos los ids.
export function dueToday(rows, learned, words, freshToday = 0, now = new Date(), errors = []) {
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  const seen = new Set(rows.map((r) => r.word));
  const due = rows.filter((r) => words.has(r.word) && !r.state?.off && toDate(r.due) <= end)
    .sort((a, b) => toDate(a.due) - toDate(b.due)).map((r) => r.word);
  const fresh = learned.filter((id) => words.has(id) && !seen.has(id)).slice(0, Math.max(0, MAX_NEW - freshToday));
  const errToday = rows.filter((r) => r.word.startsWith('err:') && !r.state?.off && r.created && localDay(toDate(r.created)) === localDay(now)).length;
  const freshErr = errors.filter((id) => words.has(id) && !seen.has(id)).slice(0, Math.max(0, MAX_NEW_ERRORS - errToday));
  return { due, fresh: [...freshErr, ...fresh] };
}

export const session = ({ due, fresh }) => [...due, ...fresh].slice(0, SESSION);
