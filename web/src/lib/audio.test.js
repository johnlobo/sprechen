import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audioSentences, audioPlan, wordMatch, dictationOk, speechOk } from './audio.js';
import { allItems, initialOrder } from './plan.js';

const lesson = {
  gramatica: { teoria: [{ id: 't1', ejemplos: [
    { de: 'Gehen Sie geradeaus!', es: '¡Siga recto!' },
    { de: 'Ich stehe um 7 Uhr auf.', es: 'con cifra: fuera' },
    { de: 'Hallo!', es: 'corta: fuera' },
  ] }] },
  pasos: {
    gramatica: [
      { id: 'e1', tipo: 'huecos', texto: 'Ich [heiße; heißen] Lena. Ich [komme|kam] aus Spanien.' },
      { id: 'e2', tipo: 'elegir', pregunta: 'Woher ___ ihr? — Wir sind aus Mexiko.', opciones: ['seid', 'sind'], correcta: 0 },
      { id: 'e3', tipo: 'ordenar', soluciones: ['Ich komme aus Spanien.'] },
      { id: 'e4', tipo: 'elegir', pregunta: 'Señora Weber, ¿cómo ___ su hija?', opciones: ['heißt'], correcta: 0 },
    ],
    lectura: [{ id: 'l1', tipo: 'texto', texto: 'Anna: Ich wohne in Berlin.\nDas ist meine Wohnung.\nEs gibt Brot, Käse und\nauch Wurst.\nLiebe Grüße, Anna' }],
    conversacion: [{ id: 'c1', tipo: 'conversacion' }],
  },
};

test('audioSentences saca frases enseñadas, sin cifras, cortas ni repetidas', () => {
  const de = audioSentences(lesson).map((s) => s.de);
  assert.deepEqual(de, ['Gehen Sie geradeaus!', 'Ich heiße Lena.', 'Ich komme aus Spanien.', 'Woher seid ihr?',
    'Wir sind aus Mexiko.', 'Ich wohne in Berlin.', 'Das ist meine Wohnung.', 'Es gibt Brot, Käse und auch Wurst.']);
  assert.equal(audioSentences(lesson)[0].es, '¡Siga recto!');
});

test('audioPlan alterna oír y decir y reutiliza frases si faltan', () => {
  const keys = audioPlan([{ de: 'a' }, { de: 'b' }, { de: 'c' }, { de: 'd' }, { de: 'e' }, { de: 'f' }], 3, () => 0.5);
  assert.equal(keys.length, 6);
  assert.deepEqual(keys.map((k) => k.split(':')[0]), ['oir', 'decir', 'oir', 'decir', 'oir', 'decir']);
  assert.equal(new Set(keys.map((k) => k.split(':')[1])).size, 6);
  assert.equal(audioPlan([{ de: 'a' }, { de: 'b' }], 3).length, 4);
  assert.deepEqual(audioPlan([]), []);
});

test('el plan de la lección pone oír y hablar antes de la conversación', () => {
  const order = initialOrder(lesson, () => 0.3);
  const items = allItems(lesson);
  assert.ok(order.every((k) => items.has(k)));
  const conv = order.indexOf('c1');
  assert.deepEqual(order.slice(conv - 6, conv).map((k) => items.get(k).kind), ['oir', 'decir', 'oir', 'decir', 'oir', 'decir']);
  assert.equal(items.get(order[conv - 1]).step, 'audio');
});

test('wordMatch marca las palabras reconocidas en orden', () => {
  const r = wordMatch('Ich wohne in Berlin.', 'ich wohne berlin');
  assert.deepEqual(r.words.map((w) => w.ok), [true, true, false, true]);
  assert.equal(r.hits, 3);
  assert.equal(r.total, 4);
  assert.equal(wordMatch('Größe — gut', 'groesse gut').hits, 2);
});

test('dictado tolerante con mayúsculas, diéresis y puntuación', () => {
  assert.ok(dictationOk('Ich heiße Lena.', 'ich heisse lena'));
  assert.ok(!dictationOk('Ich heiße Lena.', 'Ich heiße'));
});

test('repetir admite fallar una palabra o el 30 %', () => {
  assert.ok(speechOk({ hits: 2, total: 3 }));
  assert.ok(!speechOk({ hits: 1, total: 3 }));
  assert.ok(speechOk({ hits: 7, total: 10 }));
  assert.ok(!speechOk({ hits: 6, total: 10 }));
});

test('una fecha o una abreviatura no parten la frase', () => {
  const l = { pasos: { lectura: [{ texto: 'Mein Geburtstag ist am 20. Juli, am zwanzigsten Juli. Hier ist Dr. Weber aus Köln.' }] } };
  assert.deepEqual(audioSentences(l).map((s) => s.de), ['Hier ist Dr. Weber aus Köln.']);
});
