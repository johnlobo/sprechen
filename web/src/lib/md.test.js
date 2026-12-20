import { test } from 'node:test';
import assert from 'node:assert/strict';
import { md } from './md.js';

test('md convierte negrita, cursiva y listas, y escapa HTML', () => {
  assert.equal(md('**Ich bin** *Ana*'), '<p><b>Ich bin</b> <i>Ana</i></p>');
  assert.equal(md('- a\n- b'), '<ul><li>a</li><li>b</li></ul>');
  assert.equal(md('<script>'), '<p>&lt;script&gt;</p>');
});

test('md une las líneas seguidas en un párrafo y separa con línea en blanco', () => {
  assert.equal(md('Con **du** termina\nen **-st**.\n\nOtro.'), '<p>Con <b>du</b> termina en <b>-st</b>.</p><p>Otro.</p>');
  assert.equal(md('Texto:\n\n- a\n  sigue\n- b'), '<p>Texto:</p><ul><li>a sigue</li><li>b</li></ul>');
});
