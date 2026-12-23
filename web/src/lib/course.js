// Estado del curso compartido por Inicio y Curso: subniveles bloqueados, siguiente lección y avance.
import { LEVELS } from './exam.js';

// subs: /api/curso; progress: Map lección -> fila de lesson_progress; tests: Map test -> {passed, best};
// placed: índice en LEVELS que desbloqueó el test de nivel (-1 si no hay).
export function courseState(subs, progress, tests, placed) {
  // Un subnivel está bloqueado si el anterior tiene test y no está aprobado (salvo que el test de nivel lo abra).
  const locked = (i) => i > 0 && LEVELS.indexOf(subs[i].id) > placed && !!subs[i - 1].test && !tests.get(subs[i - 1].test.id)?.passed;
  const flat = subs.flatMap((s, i) => (locked(i) ? [] : s.unidades.flatMap((u, ui) =>
    u.lecciones.map((l) => ({ ...l, sub: s, unidad: u, unidadNum: ui + 1 })))));
  // Primero una lección a medias; si no hay, la primera sin completar.
  const next = flat.find((l) => progress.get(l.id)?.state) ?? flat.find((l) => !progress.get(l.id)?.completed) ?? null;
  const stats = (lessons) => ({ done: lessons.filter((l) => progress.get(l.id)?.completed).length, total: lessons.length });
  const subStats = (s) => stats(s.unidades.flatMap((u) => u.lecciones));
  return { locked, next, stats, subStats };
}

// Subnivel del alumno («A2.1»): el de su siguiente lección o, si las ha hecho todas, el último.
export function currentLevel(subs, progress, tests, placed) {
  return (courseState(subs, progress, tests, placed).next?.sub ?? subs.at(-1))?.subnivel ?? 'A1.2';
}

// Días seguidos con actividad (hasta hoy o ayer) a partir de una lista de fechas ISO.
export function streakDays(dates, now = new Date()) {
  const key = (d) => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`; };
  const days = new Set(dates.map(key));
  const d = new Date(now);
  if (!days.has(key(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(key(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
