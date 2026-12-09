import test from 'node:test';
import assert from 'node:assert/strict';
import { anelliEdifici, puntoInAnello, edificioInPunto, altezzaEdificio, areaAnello } from '../../js/layers/trasporto-fotorealistico-edifici.js';

const quad = (x, y, d = 1) => [[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]];
const feat = (id, anello, props = {}) => ({ id, properties: props, geometry: { type: 'Polygon', coordinates: [anello] } });

test('puntoInAnello: dentro e fuori', () => {
  const a = quad(0, 0, 2).slice(0, -1);
  assert.equal(puntoInAnello(1, 1, a), true);
  assert.equal(puntoInAnello(3, 1, a), false);
});

test('anelliEdifici: toglie il punto di chiusura e tiene il pezzo più grande dello stesso id', () => {
  const r = anelliEdifici([feat(7, quad(0, 0, 1)), feat(7, quad(0, 0, 3)), feat(8, quad(10, 10))]);
  assert.equal(r.length, 2);
  const e7 = r.find(e => e.id === 7);
  assert.equal(e7.anelli[0].length, 4);
  assert.equal(areaAnello(e7.anelli[0]), 9);
});

test('anelliEdifici: MultiPolygon in più anelli, geometrie o id mancanti scartati', () => {
  const multi = { id: 1, properties: {}, geometry: { type: 'MultiPolygon', coordinates: [[quad(0, 0)], [quad(5, 5)]] } };
  assert.equal(anelliEdifici([multi])[0].anelli.length, 2);
  assert.equal(anelliEdifici([{ properties: {}, geometry: { type: 'Point', coordinates: [0, 0] } }, feat(null, quad(0, 0))]).length, 0);
});

test('edificioInPunto e altezzaEdificio', () => {
  const e = anelliEdifici([feat(1, quad(0, 0, 2), { altezza: 12.5 })]);
  assert.equal(edificioInPunto(e, 1, 1).id, 1);
  assert.equal(edificioInPunto(e, 5, 5), null);
  assert.equal(altezzaEdificio({ altezza: 12.5 }), 12.5);
  assert.equal(altezzaEdificio({ altezza: 0 }), 6);
  assert.equal(altezzaEdificio({}), 6);
});
