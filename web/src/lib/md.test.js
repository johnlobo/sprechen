import { test } from 'node:test';
import assert from 'node:assert/strict';
import { md } from './md.js';

test('md convierte negrita, cursiva y listas, y escapa HTML', () => {
  assert.equal(md('**Ich bin** *Ana*'), '<p><b>Ich bin</b> <i>Ana</i></p>');
  assert.equal(md('- a\n- b'), '<ul><li>a</li><li>b</li></ul>');
  assert.equal(md('<script>'), '<p>&lt;script&gt;</p>');
});
