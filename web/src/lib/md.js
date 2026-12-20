// Markdown mínimo para las explicaciones: **negrita**, *cursiva*, listas con "- " y párrafos.
// Las líneas seguidas forman un mismo párrafo (como en Markdown); una línea en blanco lo cierra.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const inline = (s) => esc(String(s ?? '')).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');

export function md(src) {
  const out = [];
  let list = null;   // elementos de la lista en curso
  let para = null;   // líneas del párrafo en curso
  const flush = () => {
    if (para) out.push(`<p>${inline(para.join(' '))}</p>`);
    if (list) out.push(`<ul>${list.map((l) => `<li>${inline(l)}</li>`).join('')}</ul>`);
    para = list = null;
  };
  for (const raw of String(src ?? '').split('\n')) {
    const line = raw.trim();
    if (line.startsWith('- ')) {
      if (para) flush();
      (list ??= []).push(line.slice(2));
    } else if (!line) flush();
    else if (list) list[list.length - 1] += ' ' + line;   // continuación del elemento
    else (para ??= []).push(line);
  }
  flush();
  return out.join('');
}
