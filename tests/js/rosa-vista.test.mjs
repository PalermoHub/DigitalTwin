import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orientaVista } from '../../js/layers/edifici-orientamenti.js';

const nodo = dati => ({ attr: {}, dataset: dati ?? {}, setAttribute(k, v) { this.attr[k] = v; } });
const radice = () => {
  const quadro = nodo(), punto = nodo({ x: '79', y: '0' });
  return { quadro, punto, dataset: {}, querySelector: () => quadro, querySelectorAll: () => [punto] };
};

test('orientaVista: la rosa gira al contrario della vista e le lettere restano dritte', () => {
  const r = radice();
  orientaVista(r, 40);
  assert.equal(r.quadro.attr.transform, 'rotate(-40.0)');
  assert.equal(r.punto.attr.transform, 'rotate(40.0 79 0)');
});

test('orientaVista: senza azimut resta col nord in alto', () => {
  const r = radice();
  orientaVista(r);
  assert.equal(r.quadro.attr.transform, 'rotate(0.0)');
});
