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
