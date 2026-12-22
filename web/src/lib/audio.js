// Ejercicios de audio generados a partir de la lección (docs/ejercicios.md):
// «oír» = dictado (escuchar y escribir) y «decir» = escuchar y repetir en voz alta (Vosk).
// Las frases salen de lo que la lección ya enseña: ejemplos de la teoría, huecos resueltos,
// elegir con «___» resuelto, soluciones de ordenar y frases de la lectura.
import { normalize } from './check.js';

const MIN_WORDS = 3, MAX_WORDS = 10;

// Una frase completa (mayúscula al principio, . ! ? al final), sin cifras (¿«7» o «sieben»?), barras,
// puntos suspensivos, paréntesis ni huecos, y sin rastro de español (enunciados de elegir, nombres como
// Sofía o López: imposibles de adivinar en un dictado y Vosk no los reconoce).
const usable = (s) => /^[A-ZÄÖÜ].*[.!?]$/.test(s) && !/[0-9/…()[\]_«»¿¡ñáéíóú]/i.test(s)
  && s.split(/\s+/).length >= MIN_WORDS && s.split(/\s+/).length <= MAX_WORDS;

// Trocea en frases: por puntuación final, por «—» (diálogos en una línea) y por líneas. Antes une las
// líneas cortadas a mitad de frase (el YAML parte los párrafos largos), salvo las de diálogo («Anna: …»).
const split = (t) => String(t ?? '').replace(/([^.!?:\n])\n(?![^\n:]{1,20}: )/g, '$1 ')
  .split(/(?<=[.!?])(?<!\d\.|\bDr\.)\s+|\s+—\s+|\n/)
  .map((s) => s.replace(/^—\s*/, '').replace(/^[^:]{1,20}: /, '').trim()).filter(Boolean);

// Lista estable de frases candidatas: [{de, es?}] sin repetidas. El índice sirve de clave.
export function audioSentences(lesson) {
  const out = [];
  const seen = new Set();
  const add = (de, es) => {
    de = de.trim();
    const k = normalize(de);
    if (!usable(de) || seen.has(k)) return;
    seen.add(k);
    out.push(es ? { de, es } : { de });
  };
  for (const t of lesson.gramatica?.teoria ?? []) for (const e of t.ejemplos ?? []) if (!/—/.test(e.de)) add(e.de, e.es);
  for (const e of lesson.pasos?.gramatica ?? []) {
    if (e.tipo === 'huecos' && e.texto) split(e.texto.replace(/\[([^\]|;]+)[^\]]*\]/g, '$1')).forEach((s) => add(s));
    if (e.tipo === 'elegir' && e.pregunta?.includes('___') && e.opciones)
      split(e.pregunta.replace(/_{3,}/, e.opciones[e.correcta])).forEach((s) => add(s));
    if (e.tipo === 'ordenar' && e.soluciones?.[0]) add(e.soluciones[0]);
  }
  for (const e of lesson.pasos?.lectura ?? []) split(e.texto).forEach((s) => add(s));
  return out;
}

// Elige n dictados y n frases para repetir, alternados. Si no hay frases para todo, se reutilizan.
export function audioPlan(sentences, n = 3, rand = Math.random) {
  if (!sentences.length) return [];
  const idx = sentences.map((_, i) => i).sort(() => rand() - 0.5);
  const oir = idx.slice(0, n);
  const decir = [...idx.slice(n), ...oir].slice(0, n);
  const keys = [];
  for (let i = 0; i < Math.max(oir.length, decir.length); i++) {
    if (oir[i] !== undefined) keys.push(`oir:${oir[i]}`);
    if (decir[i] !== undefined) keys.push(`decir:${decir[i]}`);
  }
  return keys;
}

// Compara la frase con lo escrito u oído, palabra a palabra y en orden (subsecuencia común más larga).
// Devuelve {words: [{w, ok}] con las palabras de la frase original, hits, total}.
export function wordMatch(target, heard) {
  const shown = target.split(/\s+/).filter(Boolean);
  const t = shown.map((w) => normalize(w));
  const h = normalize(heard).split(' ').filter(Boolean);
  const L = Array.from({ length: t.length + 1 }, () => Array(h.length + 1).fill(0));
  for (let i = t.length - 1; i >= 0; i--)
    for (let j = h.length - 1; j >= 0; j--)
      L[i][j] = t[i] && t[i] === h[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ok = Array(t.length).fill(false);
  for (let i = 0, j = 0; i < t.length && j < h.length;) {
    if (t[i] && t[i] === h[j]) { ok[i] = true; i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) i++;
    else j++;
  }
  // Una «palabra» que solo es puntuación (p. ej. «—») no cuenta.
  const res = shown.map((w, i) => ({ w, ok: ok[i] || !t[i] }));
  const real = res.filter((_, i) => t[i]);
  return { words: res, hits: real.filter((x) => x.ok).length, total: real.length };
}

// Dictado correcto: las mismas palabras (sin mirar mayúsculas, ae/oe/ue/ss por ä/ö/ü/ß ni puntuación).
export const dictationOk = (target, answer) => normalize(target) === normalize(answer);

// Repetir: vale si falla como mucho una palabra o el 30 % (Vosk no siempre entiende nombres propios).
export const speechOk = ({ hits, total }) => total - hits <= Math.max(1, Math.floor(total * 0.3));
