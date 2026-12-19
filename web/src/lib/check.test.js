import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, matches, parseGaps, checkOrder } from './check.js';

test('normalize tolera diéresis, ß, mayúsculas y puntuación', () => {
  assert.equal(normalize('Heiße  Du?'), 'heisse du');
  assert.equal(normalize('Österreich'), normalize('oesterreich'));
});

test('matches distingue acierto exacto y aproximado', () => {
  assert.deepEqual(matches('bin', ['bin']), { ok: true, exact: true, expected: 'bin' });
  assert.equal(matches('heisse', ['heiße']).ok, true);
  assert.equal(matches('heisse', ['heiße']).exact, false);
  assert.equal(matches('bist', ['bin']).ok, false);
});

test('parseGaps separa texto, respuestas y pista', () => {
  assert.deepEqual(parseGaps('Ich [bin|bin\'s; sein] Ana.'), [
    { text: 'Ich ' }, { gap: 0, answers: ['bin', "bin's"], hint: 'sein' }, { text: ' Ana.' },
  ]);
  assert.equal(parseGaps('[a] y [b]').filter((p) => 'gap' in p).length, 2);
});

test('checkOrder compara la frase sin puntuación', () => {
  assert.equal(checkOrder(['Wie', 'heißt', 'du'], ['Wie heißt du?']).ok, true);
  assert.equal(checkOrder(['heißt', 'Wie', 'du'], ['Wie heißt du?']).ok, false);
});
