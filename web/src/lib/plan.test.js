import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interleave, allItems, initialOrder, addRetries, points, rounds, skipWriting, optionOrder, fillBlanks, needsMic } from './plan.js';

const lesson = {
  gramatica: { teoria: [{ id: 't1' }, { id: 't2' }] },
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
  assert.equal(order[1], 'parejas');   // tras la tabla, el juego de parejas
  assert.deepEqual(order.slice(2, 4), ['teoria:t1', 'teoria:t2']);   // la teoría, antes de los ejercicios
  assert.deepEqual(order.slice(-2), ['t1', 'c1']);
  assert.deepEqual(order.slice(4, 10).sort(), ['e1', 'e2', 'h1', 'h2', 'h3', 'o1']);
});

test('addRetries repite los fallos una vez justo antes de la conversación', () => {
  const items = allItems(lesson);
  const order = ['vocabulario-0', 'teoria:t1', 'h1', 'e1', 't1', 'c1'];
  const results = { 'vocabulario-0': false, 'teoria:t1': false, h1: false, e1: true, t1: false };
  const out = addRetries(order, 5, results, items);
  assert.deepEqual(out, ['vocabulario-0', 'teoria:t1', 'h1', 'e1', 't1', 'h1#r', 't1#r', 'c1']);
  assert.deepEqual(addRetries(out, 7, results, items), out);   // no se repite dos veces
  assert.deepEqual(addRetries(order, 3, results, items), order); // solo antes de la conversación
});

test('responder va tras el audio y antes de la conversación, y no se repasa', () => {
  const l = { ...lesson, pasos: { ...lesson.pasos, hablar: [{ id: 'r1', tipo: 'responder' }],
    lectura: [{ id: 't1', tipo: 'texto', texto: 'Ich wohne in Berlin. Das ist mein Bruder.' }] } };
  const items = allItems(l);
  const order = initialOrder(l);
  assert.deepEqual(order.slice(-2), ['r1', 'c1']);
  assert.ok(order.indexOf('oir:0') + order.indexOf('oir:1') > 0);
  assert.ok(Math.max(...order.map((k, i) => (/^(oir|decir):/.test(k) ? i : -1))) < order.indexOf('r1'));
  assert.deepEqual(addRetries(order, order.length - 1, { r1: false }, items), order);
  assert.equal(needsMic(items.get('r1')) && needsMic(items.get('decir:0')), true);
  assert.equal(needsMic(items.get('oir:0')), false);
});

test('points premia las rachas', () => {
  assert.equal(points(1), 10);
  assert.equal(points(3), 15);
});

test('rounds reparte en grupos de como mucho n y casi iguales', () => {
  const r = rounds([...Array(18).keys()], 5);
  assert.deepEqual(r.map((g) => g.length), [5, 5, 4, 4]);
  assert.deepEqual(rounds([1, 2, 3], 5), [[1, 2, 3]]);
  assert.deepEqual(rounds([], 5), []);
});

test('skipWriting salta la ronda de escribir si sabía todas', () => {
  const it = { kind: 'tarjeta', ex: { modo: 'es-de' } };
  assert.equal(skipWriting(it, []), true);
  assert.equal(skipWriting(it, ['a']), false);
  assert.equal(skipWriting({ kind: 'huecos', ex: {} }, []), false);
});

test('las opciones se barajan sin perder ninguna; verdadero/falso no', () => {
  const q = { opciones: ['a', 'b', 'c'] };
  const first = new Set();
  for (let i = 0; i < 100; i++) {
    const o = optionOrder(q);
    assert.deepEqual([...o].sort(), [0, 1, 2]);
    first.add(o[0]);
  }
  assert.equal(first.size, 3);
  assert.deepEqual(optionOrder({ tipo: 'vf' }), [true, false]);
});

test('fillBlanks rellena uno o dos huecos', () => {
  assert.equal(fillBlanks('Ich ___ müde.', 'bin'), 'Ich bin müde.');
  assert.equal(fillBlanks('Ich ___ krank und ___ hier.', 'war … bin'), 'Ich war krank und bin hier.');
});
