import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitSentences } from './sentences.js';

test('separa frases completas y guarda el resto', () => {
  assert.deepEqual(splitSentences('Hallo! Wie geht es dir? Ich bin'), [['Hallo!', 'Wie geht es dir?'], 'Ich bin']);
});

test('sin espacio tras el punto aún no es frase completa', () => {
  assert.deepEqual(splitSentences('Gut.'), [[], 'Gut.']);
});

test('final vacía el resto', () => {
  assert.deepEqual(splitSentences('Gut. Und du', true), [['Gut.', 'Und du'], '']);
});
