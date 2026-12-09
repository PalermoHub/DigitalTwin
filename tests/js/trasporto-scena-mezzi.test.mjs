import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mezziInScena, inclinazione } from '../../js/layers/trasporto-scena-mezzi.js';

const mezzo = (lungo, over = {}) => ({
  type: 'Feature', geometry: { type: 'Point', coordinates: [13.36, 38.11] },
  properties: { colore: '#ff0000', numero: '101', tipo: 'bus', bearing: 90, rotta: 'R1', direzione: 0, lungo, ...over },
});
const profili = new Map([['R1|0', { cum: [0, 100], quote: [0, 10] }]]);

test('rampa del 10%: quota a metà = 5 più l\'offset, inclinazione = atan(0,1)', () => {
  const [m] = mezziInScena([mezzo(50)], profili, 47);
  assert.equal(m.quotaM, 52);
  assert.equal(m.lng, 13.36);
  assert.equal(m.lat, 38.11);
  assert.equal(m.bearing, 90);
  assert.equal(m.tipo, 'bus');
  assert.equal(m.colore, '#ff0000');
  assert.equal(m.numero, '101');
  assert.ok(Math.abs(inclinazione(profili.get('R1|0').cum, profili.get('R1|0').quote, 50) - Math.atan(0.1)) < 1e-3);
});

test('mezzo senza profilo scartato', () => {
  assert.deepEqual(mezziInScena([mezzo(50, { rotta: 'ALTRA' })], profili, 0), []);
});

test('lungo oltre la fine: nessun NaN', () => {
  const [m] = mezziInScena([mezzo(9999)], profili, 0);
  assert.ok(Number.isFinite(m.quotaM));
  assert.equal(m.quotaM, 10);
  assert.ok(Number.isFinite(inclinazione([0, 100], [0, 10], 9999)));
});

test('inclinazione in discesa è negativa, su tratto piatto è 0', () => {
  assert.ok(inclinazione([0, 100], [10, 0], 50) < 0);
  assert.equal(inclinazione([0, 100], [3, 3], 50), 0);
});

import { fattoreVista, dimensioniMezzo, testoEtichetta } from '../../js/layers/trasporto-scena-mezzi.js';

test('fattoreVista: scala reale da vicino, fino a 4× da lontano', () => {
  assert.equal(fattoreVista(0), 1);
  assert.equal(fattoreVista(200), 1);
  assert.equal(fattoreVista(500), 2);
  assert.equal(fattoreVista(99999), 4);
});

test('dimensioniMezzo: scala reale a fattore 1, lunghezza mai oltre il massimo', () => {
  assert.deepEqual(dimensioniMezzo('bus', 1), [12, 2.6, 3.2]);
  assert.deepEqual(dimensioniMezzo('tram', 1), [30, 2.6, 3.6]);
  assert.deepEqual(dimensioniMezzo('ferrovia', 1), [70, 3.2, 4.5]);
  const [lun, lar, alt] = dimensioniMezzo('ferrovia', 4);
  assert.equal(lun, 70); // un treno non si allunga oltre la sua lunghezza massima
  assert.equal(lar, 3.2 * 4);
  assert.equal(alt, 4.5 * 4);
  assert.deepEqual(dimensioniMezzo('bus', 4), [24, 2.6 * 4, 3.2 * 4]); // bus: ×2 in lunghezza, tetto 24 m
  assert.deepEqual(dimensioniMezzo('sconosciuto', 1), dimensioniMezzo('bus', 1));
});

test('testoEtichetta: il numero della linea, vuoto se manca', () => {
  assert.equal(testoEtichetta({ numero: '101' }), '101');
  assert.equal(testoEtichetta({ numero: 'A' }), 'A');
  assert.equal(testoEtichetta({ numero: null }), '');
  assert.equal(testoEtichetta({}), '');
});

test('mezziInScena segna interrato il mezzo dentro una galleria', () => {
  const mezzo = lungo => ({ geometry: { coordinates: [13.3, 38.1] }, properties: { rotta: 'r', direzione: 0, lungo, bearing: 0, tipo: 'ferrovia', colore: '#f00', numero: 'M1' } });
  const profili = new Map([['r|0', { cum: [0, 100, 200], quote: [10, 10, 10], gallerie: [{ da: 50, a: 150, tipo: 'galleria' }] }]]);
  const [dentro, fuori] = [mezziInScena([mezzo(100)], profili, 0)[0], mezziInScena([mezzo(20)], profili, 0)[0]];
  assert.equal(dentro.interrato, true);
  assert.equal(fuori.interrato, false);
});
