import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scegliQuota, puntoSuTracciato, quotaDaCampioni } from '../../js/layers/trasporto-quote-mesh.js';

test('su terra si sceglie la superficie più bassa: i tetti e gli alberi stanno sopra la strada', () => {
  assert.equal(scegliQuota([78, 70, 64], 66), 64);
  assert.equal(scegliQuota([64], 66), 64);
});

test('fuori dalla finestra non c\'è una strada plausibile', () => {
  assert.ok(Number.isNaN(scegliQuota([120, 30], 66)));
  assert.ok(Number.isNaN(scegliQuota([], 66)));
});

test('su un ponte si sceglie la superficie più vicina alla quota attesa, non il terreno sotto', () => {
  assert.equal(scegliQuota([55, 64, 70], 65, true), 64);
});

test('punto sul tracciato: interpolazione e capi', () => {
  const coord = [[0, 0], [10, 0], [10, 10]], cum = [0, 100, 200];
  assert.deepEqual(puntoSuTracciato(coord, cum, 50), [5, 0]);
  assert.deepEqual(puntoSuTracciato(coord, cum, 150), [10, 5]);
  assert.deepEqual(puntoSuTracciato(coord, cum, -5), [0, 0]);
  assert.deepEqual(puntoSuTracciato(coord, cum, 999), [10, 10]);
});

test('quota dai campioni: interpola e ignora un campione isolato (tetto)', () => {
  const q = [10, 10, 40, 10, 10, 10]; // il 40 è un picco isolato
  assert.equal(quotaDaCampioni(q, 30, 15, 0), 10);
  const salita = [0, 1, 2, 3, 4];
  assert.ok(Math.abs(quotaDaCampioni(salita, 22.5, 15, 0) - 1.5) < 1e-9);
});

test('senza campioni vale il ripiego; i campioni mancanti si saltano', () => {
  assert.equal(quotaDaCampioni([NaN, NaN, NaN], 10, 15, 77), 77);
  assert.equal(quotaDaCampioni([], 10, 15, 77), 77);
  assert.equal(quotaDaCampioni([NaN, 5, NaN], 15, 15, 77), 5);
});
