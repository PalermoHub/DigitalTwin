import test from 'node:test';
import assert from 'node:assert/strict';
import { creaSonda, sbloccaZoom } from '../../js/spaccato/sonda.js';

// Mappa finta: come MapLibre, getStyle() non elenca i layer `custom` (i 3D tiles), getLayersOrder() sì.
function mappaFinta(layers) {
  const perId = new Map(layers.map(l => [l.id, { visibility: 'visible', ...l }]));
  const disegnati = [];
  return {
    disegnati,
    getContainer: () => ({ classList: { add() {}, remove() {} }, style: {} }),
    on() {},
    once(_evento, f) {
      disegnati.push([...perId.values()].filter(l => l.visibility !== 'none').map(l => l.id));
      f();
    },
    triggerRepaint() {},
    getStyle: () => ({ layers: [...perId.values()].filter(l => l.type !== 'custom') }),
    getLayersOrder: () => [...perId.keys()],
    getLayer: id => perId.get(id),
    getLayoutProperty: (id, _nome) => perId.get(id).visibility,
    setLayoutProperty: (id, _nome, v) => { perId.get(id).visibility = v; },
    getZoom: () => 17,
    getSource: () => undefined,
    isSourceLoaded: () => true,
    getCanvas: () => ({ width: 10, height: 10 }),
    queryRenderedFeatures: () => [{ id: 1, properties: {}, geometry: {}, source: 'edificato', layer: { paint: { 'fill-extrusion-opacity': 0, 'fill-extrusion-height': 9 } } }],
  };
}
globalThis.document = { createElement: () => ({ getContext: () => ({ drawImage() {} }) }) };

test('la cattura spegne anche i layer custom (3D tiles) e poi li riaccende', async () => {
  const map = mappaFinta([{ id: 'prg', type: 'raster' }, { id: 'edifici-fotorealistici', type: 'custom' }]);
  await creaSonda(map).cattura(['prg']);
  assert.deepEqual(map.disegnati, [['prg']]);
  assert.equal(map.getLayer('edifici-fotorealistici').visibility, 'visible');
});

test('i volumi restano visibili anche se la vista fotorealistica li ha resi trasparenti sulla mappa', async () => {
  const map = mappaFinta([{ id: 'edifici-3d', type: 'fill-extrusion' }]);
  const [edificio] = await creaSonda(map).volumi(['edifici-3d']);
  assert.equal(edificio.volume.opacita, 0.85);
});

test('sbloccaZoom: abbassa la soglia solo dei layer richiesti sopra lo zoom corrente, poi la rimette', () => {
  const strati = { alto: { id: 'alto', minzoom: 12, maxzoom: 20 }, basso: { id: 'basso', minzoom: 5 }, altro: { id: 'altro', minzoom: 15 } };
  const map = {
    getZoom: () => 11.5, getLayer: id => strati[id],
    setLayerZoomRange: (id, min, max) => Object.assign(strati[id], { minzoom: min, maxzoom: max }),
  };
  const richiudi = sbloccaZoom(map, ['alto', 'basso', 'manca']);
  assert.equal(strati.alto.minzoom, 0);
  assert.equal(strati.basso.minzoom, 5);
  assert.equal(strati.altro.minzoom, 15);
  richiudi();
  assert.deepEqual([strati.alto.minzoom, strati.alto.maxzoom], [12, 20]);
});
