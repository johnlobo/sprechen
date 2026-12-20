import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interleave, allItems, initialOrder, addRetries, points, prioritize } from './plan.js';

const lesson = {
  pasos: {
    vocabulario: [{ tipo: 'tarjeta', modo: 'de-es' }],
    gramatica: [
      { id: 'h1', tipo: 'huecos' }, { id: 'h2', tipo: 'huecos' }, { id: 'h3', tipo: 'huecos' },
      { id: 'e1', tipo: 'elegir' }, { id: 'e2', tipo: 'elegir' }, { id: 'o1', tipo: 'ordenar' },
    ],
    lectura: [{ id: 't1', tipo: 'texto' }],
    conversacion: [{ id: 'c1', tipo: 'conversacion' }],
  },
};

test('interleave no repite tipo seguido cuando es posible', () => {
  const out = interleave(lesson.pasos.gramatica, () => 0.3);
  assert.equal(out.length, 6);
  for (let i = 1; i < out.length; i++) assert.notEqual(out[i].tipo, out[i - 1].tipo);
});

test('initialOrder mantiene los pasos en orden y la explicación antes de la gramática', () => {
  const order = initialOrder(lesson);
  assert.equal(order[0], 'vocabulario-0');
  assert.equal(order[1], 'explicacion');
  assert.deepEqual(order.slice(-2), ['t1', 'c1']);
  assert.deepEqual(order.slice(2, 8).sort(), ['e1', 'e2', 'h1', 'h2', 'h3', 'o1']);
});

test('addRetries repite los fallos una vez justo antes de la conversación', () => {
  const items = allItems(lesson);
  const order = ['vocabulario-0', 'explicacion', 'h1', 'e1', 't1', 'c1'];
  const results = { 'vocabulario-0': false, h1: false, e1: true, t1: false };
  const out = addRetries(order, 5, results, items);
  assert.deepEqual(out, ['vocabulario-0', 'explicacion', 'h1', 'e1', 't1', 'h1#r', 't1#r', 'c1']);
  assert.deepEqual(addRetries(out, 7, results, items), out);   // no se repite dos veces
  assert.deepEqual(addRetries(order, 3, results, items), order); // solo antes de la conversación
});

test('points premia las rachas', () => {
  assert.equal(points(1), 10);
  assert.equal(points(3), 15);
});

test('prioritize pone primero las palabras que no sabía', () => {
  const ws = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  assert.deepEqual(prioritize(ws, ['c', 'a']).map((w) => w.id), ['a', 'c', 'b', 'd']);
  assert.deepEqual(prioritize(ws).map((w) => w.id), ['a', 'b', 'c', 'd']);
});
