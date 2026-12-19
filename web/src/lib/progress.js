// Progreso de lecciones en PocketBase (colección lesson_progress: una fila por usuario y lección).
import { pb } from './pb.js';

export async function allProgress() {
  return pb.collection('lesson_progress').getFullList({ sort: 'lesson' });
}

export async function saveProgress(user, lesson, data) {
  const body = { owner: user.id, lesson, ...data };
  try {
    const r = await pb.collection('lesson_progress').getFirstListItem(
      pb.filter('owner = {:u} && lesson = {:l}', { u: user.id, l: lesson }));
    return await pb.collection('lesson_progress').update(r.id, body);
  } catch (e) {
    if (e?.status !== 404) throw e;
    return pb.collection('lesson_progress').create(body);
  }
}
