// Trocea el texto del tutor en frases completas para leerlas en cuanto llegan.
// Devuelve [frasesCompletas, restoPendiente]. Con final=true, el resto también sale como frase.
export function splitSentences(buf, final = false) {
  const out = [];
  let m;
  while ((m = buf.match(/^(.+?[.!?…])\s+(.*)$/s))) {
    out.push(m[1].trim());
    buf = m[2];
  }
  if (final && buf.trim()) {
    out.push(buf.trim());
    buf = '';
  }
  return [out, buf];
}
