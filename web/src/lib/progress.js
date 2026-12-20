// Progreso de lecciones en PocketBase (colección lesson_progress: una fila por usuario y lección).
// state: la lección a medias ({order, pos, results, streak, points}); null cuando se termina.
import { pb } from './pb.js';

export async function allProgress() {
  return pb.collection('lesson_progress').getFullList({ sort: 'lesson' });
}

export async function getProgress(user, lesson) {
  try {
    return await pb.collection('lesson_progress').getFirstListItem(
      pb.filter('owner = {:u} && lesson = {:l}', { u: user.id, l: lesson }));
  } catch (e) {
    if (e?.status === 404) return null;
    throw e;
  }
}

// recId: id de la fila si ya se conoce (evita buscarla en cada ejercicio)
export async function saveProgress(user, lesson, data, recId = null) {
  const body = { owner: user.id, lesson, ...data };
  const id = recId ?? (await getProgress(user, lesson))?.id;
  return id ? pb.collection('lesson_progress').update(id, body) : pb.collection('lesson_progress').create(body);
}
