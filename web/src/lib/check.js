// Corrector común: compara respuestas de forma tolerante (docs/ejercicios.md).

// Normaliza para comparar: sin mayúsculas, ä=ae, ö=oe, ü=ue, ß=ss, sin puntuación final ni espacios de más.
export function normalize(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[’`´]/g, "'")
    .replace(/[.,!?¿¡;:«»"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ¿La respuesta coincide con alguna válida? exact = además coincide letra a letra (mayúsculas, diéresis).
export function matches(answer, valid) {
  const a = normalize(answer);
  const hit = valid.find((v) => normalize(v) === a);
  if (!hit) return { ok: false };
  const exact = String(answer).trim().replace(/[.!?]+$/, '') === hit.replace(/[.!?]+$/, '');
  return { ok: true, exact, expected: hit };
}

// "Ich [bin; sein] Ana." -> [{text: 'Ich '}, {gap: 0, answers: ['bin'], hint: 'sein'}, {text: ' Ana.'}]
export function parseGaps(texto) {
  const parts = [];
  const re = /\[([^\]]+)\]/g;
  let last = 0, m, n = 0;
  while ((m = re.exec(texto))) {
    if (m.index > last) parts.push({ text: texto.slice(last, m.index) });
    const [answers, hint = ''] = m[1].split(';');
    parts.push({ gap: n++, answers: answers.split('|').map((a) => a.trim()).filter(Boolean), hint: hint.trim() || null });
    last = re.lastIndex;
  }
  if (last < texto.length) parts.push({ text: texto.slice(last) });
  return parts;
}

// Ordenar: la frase construida con las fichas, comparada con las soluciones (sin puntuación).
export function checkOrder(tiles, soluciones) {
  return matches(tiles.join(' '), soluciones);
}
