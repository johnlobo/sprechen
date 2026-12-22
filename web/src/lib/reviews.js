// Repaso espaciado en PocketBase: reviews (una fila por usuario y palabra) y review_days (una por día,
// para la racha y el tope de palabras nuevas).
import { pb } from './pb.js';

export const allReviews = () => pb.collection('reviews').getFullList({ sort: 'due' });
export const allDays = () => pb.collection('review_days').getFullList({ sort: 'day' });

const save = (col, id, body) => (id ? pb.collection(col).update(id, body) : pb.collection(col).create(body));

export const saveReview = (user, word, { state, due }, id = null) => save('reviews', id, { owner: user.id, word, state, due });

export const saveDay = (user, day, { done, correct, fresh }, id = null) => save('review_days', id, { owner: user.id, day, done, correct, fresh });
