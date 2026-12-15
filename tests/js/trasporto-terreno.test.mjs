import { test } from 'node:test';
import assert from 'node:assert/strict';
import { puntoATessera, quotaInTessera, quoteTracciato } from '../../js/layers/trasporto-terreno.js';

test('puntoATessera: tessera XYZ Web Mercator e frazione dentro la tessera', () => {
  const lng = 13.3613, lat = 38.1157, z = 14, n = 2 ** z;
  const x = (lng + 180) / 360 * n;
  const r = lat * Math.PI / 180;
  const y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n;
  const p = puntoATessera(lng, lat, z);
  assert.equal(p.x, Math.floor(x));
  assert.equal(p.y, Math.floor(y));
  assert.ok(Math.abs(p.fx - (x - Math.floor(x))) < 1e-9 && Math.abs(p.fy - (y - Math.floor(y))) < 1e-9);
  assert.ok(p.fx >= 0 && p.fx < 1 && p.fy >= 0 && p.fy < 1);
});

test('quotaInTessera: bilineare e limitata al bordo', () => {
  const h = Float32Array.from([0, 10, 20, 30]);
  assert.equal(quotaInTessera(h, 2, 0.5, 0.5), 15);
  assert.equal(quotaInTessera(h, 2, 0, 0), 0);
  assert.equal(quotaInTessera(h, 2, 1, 1), 30);
  assert.equal(quotaInTessera(h, 2, 2, -1), 10);
});

test('quoteTracciato: una lettura per tessera, nessun NaN se una tessera manca', async () => {
  const coord = [[13.30, 38.1], [13.301, 38.1], [13.50, 38.1], [13.501, 38.1]];
  const chiamate = [];
  const leggi = async url => {
    chiamate.push(url);
    if (url.includes(`/${puntoATessera(13.50, 38.1, 14).x}/`)) throw new Error('404');
    return { h: Float32Array.from([40, 40, 40, 40]), lato: 2 };
  };
  const q = await quoteTracciato(coord, 'T/{z}/{x}/{y}', 14, leggi);
  assert.equal(q.length, 4);
  assert.ok(q.every(Number.isFinite), `quote ${q}`);
  assert.deepEqual(q.slice(2), [40, 40]); // tessera mancante: resta l'ultima quota valida
  assert.equal(new Set(chiamate).size, chiamate.length);
});

test('quoteTracciato: prima tessera mancante dà 0', async () => {
  const q = await quoteTracciato([[13.3, 38.1]], 'T/{z}/{x}/{y}', 14, async () => { throw new Error('x'); });
  assert.deepEqual(q, [0]);
});
