// Tras un acierto se pasa solo al siguiente ejercicio, dejando ver el «¡Bien!» un momento.
export const AUTO_MS = 1100;
export function autoNext(fn, ms = AUTO_MS) {
  const t = setTimeout(fn, ms);
  return () => clearTimeout(t);
}
