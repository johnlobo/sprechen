// Markdown mínimo para las explicaciones: **negrita**, *cursiva*, listas con "- " y párrafos.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');

export function md(src) {
  const out = [];
  let list = null;
  for (const raw of String(src ?? '').split('\n')) {
    const line = raw.trim();
    if (line.startsWith('- ')) {
      (list ??= []).push(`<li>${inline(line.slice(2))}</li>`);
      continue;
    }
    if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; }
    if (line) out.push(`<p>${inline(line)}</p>`);
  }
  if (list) out.push(`<ul>${list.join('')}</ul>`);
  return out.join('');
}
