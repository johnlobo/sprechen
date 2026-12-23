// Situaciones a medida del alumno (colección scenarios, docs/escenarios.md) y su subnivel actual.
import { pb } from './pb.js';
import * as api from './api.js';
import { allProgress } from './progress.js';
import { attempts, summary } from './tests.js';
import { placedIndex } from './exam.js';
import { currentLevel } from './course.js';

export const NIVELES = ['A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1.1', 'B1.2'];

export const misSituaciones = () => pb.collection('scenarios').getFullList({ sort: '-created' });
export const borrarSituacion = (id) => pb.collection('scenarios').delete(id);
export const guardarSituacion = (user, { situacion, subnivel, ficha }) =>
  pb.collection('scenarios').create({ owner: user.id, titulo: ficha.titulo, situacion, subnivel, ficha });

// Una situación guardada con la forma que usa Talk.
export const comoEscenario = (r) => ({ key: 'mio:' + r.id, title: r.titulo, description: r.ficha.descripcion, subnivel: r.subnivel, ficha: r.ficha });

export async function miNivel(user) {
  try {
    const [subs, p, a] = await Promise.all([api.curso(), allProgress(), attempts(user)]);
    return currentLevel(subs, new Map(p.map((r) => [r.lesson, r])), summary(a), placedIndex(a));
  } catch {
    return 'A1.2';   // sin el progreso, un nivel prudente
  }
}
