// Diccionario compartido: formas -> palabra, y texto -> fichas tocables.
import { normalize } from './check.js';

export function formIndex(lexico) {
  const idx = new Map();
  const add = (form, w) => { const k = normalize(form); if (k && !idx.has(k)) idx.set(k, w); };
  for (const w of lexico) {
    add(w.de, w);
    if (w.pl) add(w.pl, w);
    for (const f of w.formas ?? []) add(f, w);
  }
  return idx;
}

// "Ich bin Ana." -> [{t: 'Ich', w}, {t: ' '}, {t: 'bin', w}, {t: ' Ana.'}...] (w = palabra del diccionario o undefined)
export function tokenize(text, idx) {
  return String(text).split(/([A-Za-zÄÖÜäöüß']+)/).filter((t) => t !== '').map((t) => {
    const w = /[A-Za-zÄÖÜäöüß]/.test(t) ? idx.get(normalize(t)) : undefined;
    return w ? { t, w } : { t };
  });
}

// "der Termin, -e" / "kommen" / "Guten Tag!"
export function label(w) {
  return (w.art ? w.art + ' ' : '') + w.de + (w.pl ? ` (pl. ${w.pl})` : '');
}
