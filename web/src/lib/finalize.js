import { pb } from './pb.js';
import * as api from './api.js';

// Cierra una conversación: pide las correcciones (si el usuario habló) y las guarda.
// Lo usan el botón «Terminar», la salida sin terminar y el historial (conversaciones a medias).
export async function finalize(convId, hist) {
  let result = { items: [], summary: '' };
  if (hist.some((m) => m.role === 'user')) result = await api.correct(hist.slice(-60));
  await pb.collection('conversations').update(convId, {
    ended: new Date().toISOString(), corrections: result.items, summary: result.summary,
  });
  return result;
}
