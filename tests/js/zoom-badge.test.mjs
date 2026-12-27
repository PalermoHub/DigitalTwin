import test from 'node:test';
import assert from 'node:assert/strict';

test('il numero dello zoom ha sempre un decimale', async () => {
  globalThis.window = { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), location: { search: '', hostname: 'localhost', href: 'http://localhost/mappa.html' } };
  const el = { 'zoom-slider': { addEventListener() {} }, 'zoom-badge': {} };
  globalThis.document = { getElementById: id => el[id], baseURI: 'http://localhost/', addEventListener() {} };
  let z = 15, avvisa;
  const { collegaZoom } = await import('../../js/core/strumenti.js');
  collegaZoom({ getZoom: () => z, setZoom() {}, on: (_, f) => { avvisa = f; } });
  assert.equal(el['zoom-badge'].textContent, '15.0');
  z = 12.44; avvisa();
  assert.equal(el['zoom-badge'].textContent, '12.4');
  delete globalThis.document;
});
