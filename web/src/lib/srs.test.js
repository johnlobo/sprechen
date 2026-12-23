import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grade, modeFor, checkWord, learnedWords, dueToday, session, localDay, spoken, SESSION, MAX_NEW, MAX_NEW_GRAMMAR, grammarTopics, learnedGrammar, topicExercise, countKinds } from './srs.js';

const now = new Date(2026, 11, 22, 10);
const days = (due) => Math.round((new Date(due) - now) / 864e5);
const termin = { id: 'termin', art: 'der', de: 'Termin', es: 'cita' };

test('fallar vuelve mañana y acertar espacia cada vez más', () => {
  assert.equal(days(grade(null, false, now).due), 1);
  let r = grade(null, true, now), t = now, prev = 0;
  for (let i = 0; i < 5; i++) {
    const gap = (new Date(r.due) - t) / 864e5;
    assert.ok(gap > prev, `${gap} > ${prev}`);
    if (i < 2) assert.ok(gap <= 7);
    prev = gap; t = new Date(r.due);
    r = grade(JSON.parse(JSON.stringify(r.state)), true, t);
  }
});

test('se reconoce hasta dos aciertos seguidos y luego se escribe; un fallo vuelve atrás', () => {
  let s = null;
  assert.equal(modeFor(s, termin), 'ver');
  s = grade(s, true, now).state; assert.equal(modeFor(s, termin), 'ver');
  s = grade(s, true, now).state; assert.equal(modeFor(s, termin), 'escribir');
  assert.equal(modeFor(s, { de: 'Geht es am … um …?' }), 'ver');
  s = grade(s, false, now).state; assert.equal(modeFor(s, termin), 'ver');
});

test('checkWord exige el artículo y dice qué falla', () => {
  assert.ok(checkWord(termin, 'der termin').ok);
  assert.equal(checkWord(termin, 'Termin').note, 'Falta el artículo.');
  assert.equal(checkWord(termin, 'die Termin').note, 'El artículo no es ese.');
  assert.equal(checkWord(termin, 'der Tisch').note, undefined);
  assert.ok(checkWord({ de: 'zu (+ adjetivo)' }, 'zu').ok);
  assert.equal(spoken({ de: 'zu (+ adjetivo)' }), 'zu');
});

test('learnedWords: solo lecciones terminadas, las no sabidas primero', () => {
  const subs = [{ unidades: [{ lecciones: [{ id: 'l1', vocabulario: ['a', 'b'] }, { id: 'l2', vocabulario: ['b', 'c'] }, { id: 'l3', vocabulario: ['d'] }] }] }];
  const p = new Map([['l1', { completed: true }], ['l2', { completed: true, unknown: ['c'] }], ['l3', { completed: false }]]);
  assert.deepEqual(learnedWords(subs, p), ['c', 'a', 'b']);
});

test('dueToday: atrasadas primero, lo de esta noche cuenta, tope de nuevas y palabras borradas fuera', () => {
  const learned = Array.from({ length: 30 }, (_, i) => 'n' + i);
  const words = new Map([...learned, 'x', 'y', 'z'].map((id) => [id, { id }]));
  const iso = (h) => new Date(now.getTime() + h * 36e5).toISOString().replace('T', ' ');
  const rows = [{ word: 'x', due: iso(5) }, { word: 'y', due: iso(-48) }, { word: 'z', due: iso(24) }, { word: 'borrada', due: iso(-1) }, { word: 'n0', due: iso(99) }];
  const q = dueToday(rows, learned, words, 0, now);
  assert.deepEqual(q.due, ['y', 'x']);
  assert.equal(q.fresh.length, MAX_NEW);
  assert.equal(q.fresh[0], 'n1');
  assert.equal(dueToday(rows, learned, words, 7, now).fresh.length, 3);
  assert.equal(dueToday(rows, learned, words, 50, now).fresh.length, 0);
  assert.equal(session({ due: learned, fresh: ['x'] }).length, SESSION);
});

test('localDay usa el día local', () => assert.equal(localDay(new Date(2026, 0, 5, 23, 59)), '2026-01-05'));

test('gramática: temas de lecciones terminadas, los fallados primero y con su tope diario', () => {
  const lec = (id, n) => ({ id, gramatica: Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, titulo: `T${i + 1}`, ejercicios: [`e${i + 1}`] })) });
  const topics = grammarTopics([{ unidades: [{ lecciones: [lec('l1', 3), lec('l2', 2), { id: 'l4' }, lec('l3', 1)] }] }]);
  const p = new Map([['l1', { completed: true, results: { e2: false, e1: true } }], ['l2', { completed: true, results: { 'teoria:t2': false } }], ['l3', { completed: false }]]);
  const ids = learnedGrammar(topics, p);
  assert.deepEqual(ids, ['gr:l1:t2', 'gr:l2:t2', 'gr:l1:t1', 'gr:l1:t3', 'gr:l2:t1']);
  const words = new Map(topics.map((t) => [t.id, t]));
  assert.deepEqual(dueToday([], [], words, 0, now, [], ids).fresh, ids.slice(0, MAX_NEW_GRAMMAR));
  const rows = [{ word: 'gr:l1:t2', due: new Date(now.getTime() - 1).toISOString(), created: now.toISOString() }];
  assert.deepEqual(dueToday(rows, [], words, 50, now, [], ids), { due: ['gr:l1:t2'], fresh: ['gr:l2:t2', 'gr:l1:t1'] });
  assert.deepEqual(countKinds(['gr:l1:t2', 'err:a:0', 'tisch']), { gramatica: 1, errores: 1, palabras: 1 });
});

test('topicExercise va rotando y la gramática no tiene el tope de 7 días', () => {
  const t = { ejercicios: ['a', 'b', 'c'] };
  assert.deepEqual([undefined, 1, 2, 3].map((n) => topicExercise(t, n)), ['a', 'b', 'c', 'a']);
  let word = null, gram = null, at = now;
  for (let i = 0; i < 2; i++) { word = grade(word, true, at); gram = grade(gram, true, at, false); at = new Date(gram.due); word = word.state; gram = gram.state; }
  assert.ok(gram.card.scheduled_days > 7 && word.card.scheduled_days <= 7);
});
