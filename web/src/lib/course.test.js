import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courseState, currentLevel, streakDays } from './course.js';

const subs = [
  { id: 'a1.1', test: { id: 'a1.1-test' }, unidades: [{ lecciones: [{ id: 'x1' }, { id: 'x2' }] }] },
  { id: 'a1.2', test: null, unidades: [{ lecciones: [{ id: 'y1' }] }] },
];

test('courseState bloquea el subnivel siguiente y elige la siguiente lección', () => {
  const progress = new Map([['x1', { completed: true }]]);
  const s = courseState(subs, progress, new Map(), -1);
  assert.equal(s.locked(1), true);
  assert.equal(s.next.id, 'x2');
  assert.deepEqual(s.subStats(subs[0]), { done: 1, total: 2 });
  const s2 = courseState(subs, new Map([['x1', { completed: true }], ['x2', { completed: true }]]), new Map([['a1.1-test', { passed: true }]]), -1);
  assert.equal(s2.locked(1), false);
  assert.equal(s2.next.id, 'y1');
});

test('streakDays cuenta días seguidos hasta hoy o ayer', () => {
  const now = new Date(2026, 11, 21, 12);
  assert.equal(streakDays([new Date(2026, 11, 21), new Date(2026, 11, 20), new Date(2026, 11, 19)], now), 3);
  assert.equal(streakDays([new Date(2026, 11, 20), new Date(2026, 11, 19)], now), 2);
  assert.equal(streakDays([new Date(2026, 11, 18)], now), 0);
});

test('currentLevel: el de la siguiente lección o, con todo hecho, el último', () => {
  const s = subs.map((x) => ({ ...x, subnivel: x.id.toUpperCase() }));
  assert.equal(currentLevel(s, new Map(), new Map(), -1), 'A1.1');
  const done = new Map(['x1', 'x2', 'y1'].map((id) => [id, { completed: true }]));
  assert.equal(currentLevel(s, done, new Map([['a1.1-test', { passed: true }]]), -1), 'A1.2');
});
