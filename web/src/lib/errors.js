// Banco de errores (docs/ejercicios.md): las correcciones del tutor se convierten en ejercicios.
// Salen de conversations.corrections (sin copiarlas: si se borra la conversación, desaparecen) y de oral_errors,
// los de «Responde en voz alta». Su repaso se guarda en reviews con la clave «err:<id de la fila>:<posición>».
import { normalize } from './check.js';
import { wordMatch, speechOk } from './audio.js';

const MAX_WORDS = 25, MAX_TILES = 12, MAX_SPOKEN = 12;
const count = (s) => normalize(s).split(' ').filter(Boolean).length;

// Una fila de oral_errors con la forma de una conversación de una sola corrección.
export const oralAsConv = (r) => ({ id: r.id, created: r.created, oral: true, question: r.question, corrections: [r] });

// convs: conversaciones con corrections. Devuelve [{id, conv, question, date, original, corrected, explanation}] que
// sirven para practicar, de la más antigua a la más nueva y sin repetir la misma frase corregida.
export function errorItems(convs) {
  const out = [], seen = new Set();
  for (const c of [...convs].sort((a, b) => String(a.created).localeCompare(String(b.created)))) {
    (Array.isArray(c.corrections) ? c.corrections : []).forEach((x, i) => {
      const e = { id: `err:${c.id}:${i}`, conv: c.oral ? null : c.id, question: c.question || '', date: c.created, original: String(x?.original ?? '').trim(),
        corrected: String(x?.corrected ?? '').trim(), explanation: String(x?.explanation ?? '').trim() };
      const k = normalize(e.corrected);
      if (!k || !e.original || seen.has(k) || !errorExercise(e)) return;
      seen.add(k);
      out.push(e);
    });
  }
  return out;
}

// Ejercicio para corregir la frase: 'huecos' en lo que estaba mal, u 'ordenar' si el fallo era el orden, sobraba
// algo o cambia casi todo. null si no se puede practicar (alternativas «a / b», sin cambios, muy larga…).
export function errorExercise({ original, corrected, explanation }) {
  if (/[/()[\]|;…]/.test(corrected) || normalize(original) === normalize(corrected)) return null;
  const n = count(corrected);
  if (n < 2 || n > MAX_WORDS) return null;
  const { words, hits, total } = wordMatch(corrected, original);
  const changed = words.filter((w) => !w.ok).map((w) => normalize(w.w));
  // Palabras de la frase original que no se han aprovechado: si ahí está todo lo cambiado, solo fallaba el
  // orden (o sobraba algo).
  const leftover = normalize(original).split(' ');
  const take = (w) => { const i = leftover.indexOf(w); if (i < 0) return false; leftover.splice(i, 1); return true; };
  words.filter((w) => w.ok).forEach((w) => take(normalize(w.w)));
  const onlyOrder = changed.every(take);
  if (onlyOrder || hits / total < 0.4) {
    if (n > MAX_TILES) return null;
    return { tipo: 'ordenar', fichas: corrected.split(/\s+/), soluciones: [corrected], explicacion: explanation };
  }
  // Un hueco por cada tramo cambiado; la puntuación final queda fuera del hueco.
  let texto = '';
  for (let i = 0; i < words.length; i++) {
    if (words[i].ok) { texto += words[i].w + ' '; continue; }
    const run = [words[i].w];
    while (i + 1 < words.length && !words[i + 1].ok) run.push(words[++i].w);
    const [, pre, body, post] = run.join(' ').match(/^([«"„“]*)(.*?)([.,!?:«»"“”]*)$/s);
    texto += `${pre}[${body}]${post} `;
  }
  return { tipo: 'huecos', texto: texto.trim(), explicacion: explanation };
}

// Con el error ya dominado por escrito, se dice en voz alta (si no es muy larga).
export const canSpeak = (e) => count(e.corrected) <= MAX_SPOKEN;

// Al decirla vale lo mismo que en «repetir», pero lo que estaba mal tiene que haberse oído bien.
export function spokenOk(e, heard) {
  const diff = wordMatch(e.corrected, heard);
  const before = wordMatch(e.corrected, e.original);
  const fixed = before.words.every((w, i) => w.ok || diff.words[i].ok);
  // si el fallo era de orden o sobraba algo, no puede volver a sonar igual que la frase original
  return { diff, ok: speechOk(diff) && fixed && normalize(heard) !== normalize(e.original) };
}
