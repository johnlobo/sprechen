// Repaso espaciado en PocketBase: reviews (una fila por usuario y palabra) y review_days (una por día,
// para la racha y el tope de palabras nuevas).
import { pb } from './pb.js';
import { errorItems, oralAsConv } from './errors.js';

export const allReviews = () => pb.collection('reviews').getFullList({ sort: 'due' });

// Errores de las conversaciones terminadas y de las respuestas orales, listos para practicar.
export async function allErrors() {
  const [convs, oral] = await Promise.all([
    pb.collection('conversations').getFullList({ filter: "ended != ''", sort: 'created', fields: 'id,created,corrections' }),
    pb.collection('oral_errors').getFullList({ sort: 'created' }),
  ]);
  return errorItems([...convs, ...oral.map(oralAsConv)]);
}

export const saveOralError = (user, { lesson, question, original, corrected, explanation }) =>
  pb.collection('oral_errors').create({ owner: user.id, lesson, question, original, corrected, explanation });
export const deleteOralError = (id) => pb.collection('oral_errors').delete(id);

export const allDays = () => pb.collection('review_days').getFullList({ sort: 'day' });

const save = (col, id, body) => (id ? pb.collection(col).update(id, body) : pb.collection(col).create(body));

export const saveReview = (user, word, { state, due }, id = null) => save('reviews', id, { owner: user.id, word, state, due });

export const saveDay = (user, day, { done, correct, fresh }, id = null) => save('review_days', id, { owner: user.id, day, done, correct, fresh });
