import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORE_UNICO, COLORE_SENZA_VALORE, fidDi, coloriRisultati } from '../../js/core/tabella/colora.js';

const riga = (fid, altezza) => ({ chiave: `edifici:${fid}`, proprieta: { fid, altezza } });

test('i fid sono numeri presi dalle proprietà', () => assert.deepEqual(fidDi([riga(7, 1), riga(9, 2)]), [7, 9]));
test('colore unico', () => {
  const out = coloriRisultati([riga(1, 3), riga(2, null)], null);
  assert.deepEqual([...out.perFid], [[1, COLORE_UNICO], [2, COLORE_UNICO]]);
  assert.deepEqual([out.legenda[0].n, out.senzaValore], [2, 0]);
});
test('il vuoto ha un colore suo, lo zero è un valore', () => {
  const out = coloriRisultati([riga(1, 0), riga(2, null), riga(3, '')], 'altezza');
  assert.notEqual(out.perFid.get(1), COLORE_SENZA_VALORE);
  assert.deepEqual([out.perFid.get(2), out.perFid.get(3), out.senzaValore], [COLORE_SENZA_VALORE, COLORE_SENZA_VALORE, 2]);
});
test('pochi valori distinti: una classe per valore', () => {
  const out = coloriRisultati([riga(1, 0), riga(2, 1), riga(3, 1), riga(4, 2)], 'altezza');
  assert.deepEqual(out.legenda.map(v => [v.da, v.a, v.n]), [[0, 0, 1], [1, 1, 2], [2, 2, 1]]);
});
test('distribuzione sbilanciata: le classi sono per quantili, non a intervalli uguali', () => {
  const righe = [...Array.from({ length: 99 }, (_, i) => riga(i + 1, i + 1)), riga(100, 10000)];
  const out = coloriRisultati(righe, 'altezza');
  assert.deepEqual(out.legenda.map(v => v.n), [20, 20, 20, 20, 20]);
  assert.equal(out.legenda.at(-1).a, 10000);
});
test('valori uguali nella stessa classe', () => {
  const righe = [...Array.from({ length: 90 }, (_, i) => riga(i + 1, 1)), ...Array.from({ length: 10 }, (_, i) => riga(91 + i, i + 2))];
  const out = coloriRisultati(righe, 'altezza');
  assert.ok(out.legenda.length <= 5 && out.legenda.every(v => v.n > 0));
  assert.equal(new Set(Array.from({ length: 90 }, (_, i) => out.perFid.get(i + 1))).size, 1);
  assert.equal(out.legenda.reduce((s, v) => s + v.n, 0), 100);
});
test('nessuna riga', () => assert.deepEqual(coloriRisultati([], 'altezza'), { perFid: new Map(), legenda: [], senzaValore: 0 }));
