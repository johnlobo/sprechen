import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errorItems, errorExercise, spokenOk, oralAsConv } from './errors.js';
import { dueToday, modeFor, MAX_NEW_ERRORS } from './srs.js';
import { parseGaps } from './check.js';

const e = (original, corrected) => ({ original, corrected, explanation: 'x' });

test('hueco en lo que estaba mal, sin la puntuación', () => {
  const x = errorExercise(e('ich habe gestern ins kino gegangen', 'Ich bin gestern ins Kino gegangen.'));
  assert.equal(x.texto, 'Ich [bin] gestern ins Kino gegangen.');
  assert.equal(errorExercise(e('ich habe das gekauft gestern hose', 'Ich habe das gestern gekaufte Hemd.')).tipo, 'huecos');
  const y = errorExercise(e('er wohnt in berlin seit', 'Er wohnt in Berlin seit zwei Jahren.'));
  assert.equal(y.texto, 'Er wohnt in Berlin seit [zwei Jahren].');
  assert.deepEqual(parseGaps(y.texto).filter((p) => 'gap' in p).map((p) => p.answers), [['zwei Jahren']]);
});

test('ordenar si falla el orden, sobra algo o cambia casi todo', () => {
  assert.equal(errorExercise(e('morgen ich arbeite', 'Morgen arbeite ich.')).tipo, 'ordenar');
  assert.equal(errorExercise(e('ich bin habe hunger', 'Ich habe Hunger.')).tipo, 'ordenar');
  assert.equal(errorExercise(e('mir gusta café', 'Ich mag Kaffee.')).tipo, 'ordenar');
});

test('no se practican alternativas, frases iguales ni vacías', () => {
  assert.equal(errorExercise(e('a b', 'Ich gehe / fahre.')), null);
  assert.equal(errorExercise(e('ich heisse ana', 'Ich heiße Ana.')), null);
  const convs = [{ id: 'c2', created: '2026-12-21', corrections: [e('ich bin hunger', 'Ich habe Hunger.')] },
    { id: 'c1', created: '2026-12-20', corrections: [e('', ''), e('ich hunger', 'ich habe Hunger')] }, { id: 'c3', created: '2026-12-22', corrections: null }];
  assert.deepEqual(errorItems(convs).map((x) => x.id), ['err:c1:1']);
});

test('decirla exige haber corregido el error', () => {
  const x = e('ich habe gestern ins kino gegangen', 'Ich bin gestern ins Kino gegangen.');
  assert.ok(spokenOk(x, 'ich bin gestern ins kino gegangen').ok);
  assert.ok(spokenOk(x, 'ich bin gestern kino gegangen').ok);
  assert.ok(!spokenOk(x, 'ich habe gestern ins kino gegangen').ok);
  assert.ok(!spokenOk(e('morgen ich arbeite', 'Morgen arbeite ich.'), 'morgen ich arbeite').ok);
});

test('el repaso mezcla errores nuevos con tope y respeta los descartados', () => {
  const now = new Date(2026, 11, 22, 10);
  const errs = Array.from({ length: 9 }, (_, i) => ({ id: 'err:c:' + i, corrected: 'Ich habe Hunger.' }));
  const items = new Map([...errs.map((x) => [x.id, x]), ['a', { id: 'a', de: 'a' }]]);
  const rows = [{ word: 'err:c:0', due: '2026-12-20 10:00:00.000Z', created: '2026-12-10 10:00:00.000Z', state: { off: true } },
    { word: 'err:c:1', due: '2027-01-20 10:00:00.000Z', created: new Date(now - 36e5).toISOString().replace('T', ' '), state: {} }];
  const q = dueToday(rows, ['a'], items, 0, now, errs.map((x) => x.id));
  assert.deepEqual(q.due, []);
  assert.equal(q.fresh.length, MAX_NEW_ERRORS - 1 + 1);
  assert.equal(q.fresh[0], 'err:c:2');
  assert.equal(q.fresh.at(-1), 'a');
  assert.equal(modeFor({ racha: 1 }, errs[0]), 'corregir');
  assert.equal(modeFor({ racha: 2 }, errs[0]), 'decir');
});

test('los errores de las respuestas orales entran en el banco con su pregunta', () => {
  const rows = [{ id: 'o1', created: '2026-12-23', question: 'Was trinkst du?', original: 'ich trinke ein kaffee', corrected: 'Ich trinke einen Kaffee.', explanation: 'x' },
    { id: 'o2', created: '2026-12-24', question: 'Was trinkst du?', original: 'ich trinke eine kaffee', corrected: 'Ich trinke einen Kaffee.', explanation: 'x' }];
  const items = errorItems([...rows.map(oralAsConv), { id: 'c1', created: '2026-12-22', corrections: [e('ich habe ein hund', 'Ich habe einen Hund.')] }]);
  assert.deepEqual(items.map((x) => [x.id, x.conv, x.question]), [['err:c1:0', 'c1', ''], ['err:o1:0', null, 'Was trinkst du?']]);
});
