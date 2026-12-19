import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formIndex, tokenize, label } from './lexicon.js';

const lex = [
  { id: 'sein', de: 'sein', formas: ['bin', 'bist'] },
  { id: 'frau', de: 'Frau', art: 'die', pl: 'Frauen' },
];

test('tokenize marca las formas del diccionario', () => {
  const toks = tokenize('Ich bin Frau Weber.', formIndex(lex));
  assert.deepEqual(toks.filter((t) => t.w).map((t) => [t.t, t.w.id]), [['bin', 'sein'], ['Frau', 'frau']]);
  assert.equal(toks.map((t) => t.t).join(''), 'Ich bin Frau Weber.');
});

test('label muestra artículo y plural', () => {
  assert.equal(label(lex[1]), 'die Frau (pl. Frauen)');
});
