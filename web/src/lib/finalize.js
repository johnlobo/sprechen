import { pb } from './pb.js';
import * as api from './api.js';

// Cierra una conversación: pide las correcciones (si el usuario habló) y las guarda.
// Lo usan el botón «Terminar», la salida sin terminar y el historial (conversaciones a medias).
// lesson: {leccion, ejercicio} o {ficha, subnivel} para que el servidor evalúe también los objetivos.
export async function finalize(convId, hist, lesson = null) {
  let result = { items: [], summary: '' };
  if (hist.some((m) => m.role === 'user')) result = await api.correct(hist.slice(-60), lesson ?? {});
  await pb.collection('conversations').update(convId, {
    ended: new Date().toISOString(), corrections: result.items, summary: result.summary,
  });
  return result;
}
