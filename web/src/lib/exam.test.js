import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sample, itemsById, scoreAuto, verdict, weakTopics } from './exam.js';

const T = {
  secciones: {
    horen: { grupos: [{ elegir: 1, items: [{ id: 'h1', tipo: 'escuchar', tema: 'u1', preguntas: [{ correcta: 1 }, { correcta: false }] }, { id: 'h2', tipo: 'escuchar', preguntas: [] }] }] },
    lesen: { grupos: [{ elegir: 1, items: [{ id: 'l1', tipo: 'texto', tema: 'u2', preguntas: [{ correcta: 0 }] }] }] },
    schreiben: { grupos: [{ elegir: 1, items: [{ id: 's1', tipo: 'huecos', tema: 'u3', texto: 'Ich [bin] Ana und [heiße] so.' }] },
      { elegir: 1, items: [{ id: 'r1', tipo: 'redaccion' }] }] },
    sprechen: { grupos: [{ elegir: 1, items: [{ id: 'k1', tipo: 'conversacion' }] }] },
  },
};

test('sample elige de cada grupo y respeta el orden de las secciones', () => {
  const ids = sample(T, () => 0.9);
  assert.equal(ids.length, 5);
  assert.ok(['h1', 'h2'].includes(ids[0]));
  assert.deepEqual(ids.slice(1), ['l1', 's1', 'r1', 'k1']);
});

test('scoreAuto cuenta preguntas y huecos', () => {
  const by = itemsById(T);
  assert.deepEqual(scoreAuto(by.get('h1'), [1, true]), { earned: 1, total: 2 });
  assert.deepEqual(scoreAuto(by.get('s1'), ['bin', 'heisse']), { earned: 2, total: 2 });   // ss por ß vale
  assert.deepEqual(scoreAuto({ tipo: 'elegir', correcta: 2 }, [2]), { earned: 1, total: 1 });
});

test('verdict: 60 % de media y ninguna parte por debajo del 40 %', () => {
  const by = itemsById(T);
  const full = { h1: { earned: 2, total: 2 }, l1: { earned: 1, total: 1 }, s1: { earned: 2, total: 2 }, k1: { earned: 4, total: 4 } };
  assert.equal(verdict(full, by).passed, true);
  const weak = { ...full, k1: { earned: 1, total: 4 } };   // hablar 25 %: media 81 % pero suspende
  const v = verdict(weak, by);
  assert.equal(v.sections.sprechen, 25);
  assert.equal(v.passed, false);
  assert.deepEqual(weakTopics({ h1: { earned: 0, total: 2 }, l1: { earned: 1, total: 1 } }, by), ['u1']);
});

import { sampleBlock, blockPassed, placedIndex } from './exam.js';

test('test de nivel: bloque, umbral y subnivel desbloqueado', () => {
  const b = { grupos: [{ elegir: 2, items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }] };
  assert.equal(sampleBlock(b).length, 2);
  assert.equal(blockPassed([{ earned: 3, total: 4 }], 0.7), true);
  assert.equal(blockPassed([{ earned: 2, total: 4 }], 0.7), false);
  assert.equal(blockPassed([], 0.7), false);
  assert.equal(placedIndex([]), -1);
  assert.equal(placedIndex([{ test: 'nivelacion', finished: true, sections: { nivel: 'a2.1' } },
    { test: 'nivelacion', finished: true, sections: { nivel: 'a1.2' } },
    { test: 'a1.1-test', finished: true, sections: {} }]), 2);
});
