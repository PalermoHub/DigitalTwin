// tests/js/tabella-strumenti.test.mjs
globalThis.document = { createElement: () => ({ style: {}, className: '', remove() {} }), addEventListener() {}, removeEventListener() {} };
import test from 'node:test';
import assert from 'node:assert/strict';
import { collegaStrumenti } from '../../js/core/tabella/strumenti.js';
import { riquadro } from '../../js/core/tabella/geom.js';

function mappaFinta() {
  const gestori = {};
  const canvas = { style: {} };
  return {
    gestori,
    on: (e, f) => { (gestori[e] ??= new Set()).add(f); },
    off: (e, f) => gestori[e]?.delete(f),
    emetti: (e, ev) => [...(gestori[e] ?? [])].forEach(f => f(ev)),
    unproject: ([x, y]) => ({ lng: x / 100, lat: y / 100 }),
    getCanvas: () => canvas,
    getCanvasContainer: () => ({ append() {}, contains: () => false }),
    getLayer: () => undefined,
    queryRenderedFeatures: () => [],
    dragPan: { enable() {}, disable() {} },
    doubleClickZoom: { enable() {}, disable() {} },
    getSource: () => undefined,
  };
}
const evento = (x, y, extra = {}) => ({ point: { x, y }, lngLat: { lng: x / 100, lat: y / 100 }, originalEvent: { ctrlKey: false, metaKey: false, ...extra }, preventDefault() {} });

test('modo click: un clic dà un piccolo riquadro attorno al punto; Ctrl chiede di aggiungere', () => {
  const m = mappaFinta();
  const criteri = [];
  const s = collegaStrumenti(m, { suCriterio: (p, o) => criteri.push([p, o]), suMessaggio: () => {} });
  s.imposta('click');
  m.emetti('click', evento(500, 500));
  assert.equal(criteri.length, 1);
  assert.equal(criteri[0][0].length, 1);
  assert.equal(criteri[0][1].aggiungi, false);
  m.emetti('click', evento(500, 500, { ctrlKey: true }));
  assert.equal(criteri[1][1].aggiungi, true);
});

test('modo click: se sotto il puntatore c’è un’area (l’impronta di un edificio) il criterio è quella, non il riquadro', () => {
  const m = mappaFinta();
  const criteri = [];
  const punti = [];
  const impronta = [riquadro([2, 2], [4, 4])]; // anelli GeoJSON, come li restituisce l’impronta dell’edificio
  const s = collegaStrumenti(m, {
    suCriterio: (p, o) => criteri.push([p, o]),
    suMessaggio: () => {},
    areaSottoClic: punto => { punti.push(punto); return impronta; },
  });
  s.imposta('click');
  m.emetti('click', evento(500, 700));
  assert.equal(criteri.length, 1);
  assert.deepEqual(punti, [{ x: 500, y: 700 }], 'riceve il punto del clic in pixel');
  assert.deepEqual(criteri[0][0], impronta, 'passa l’area, non il riquadro attorno al puntatore');
  assert.equal(criteri[0][1].aggiungi, false);
  m.emetti('click', evento(500, 700, { ctrlKey: true }));
  assert.deepEqual(criteri[1][0], impronta);
  assert.equal(criteri[1][1].aggiungi, true, 'Ctrl vale anche per l’area');
});

test('modo click: con areaSottoClic vuota resta il riquadro di ±6 px, in [lon, lat]', () => {
  const m = mappaFinta();
  const criteri = [];
  const s = collegaStrumenti(m, { suCriterio: p => criteri.push(p), suMessaggio: () => {}, areaSottoClic: () => [] });
  s.imposta('click');
  m.emetti('click', evento(300, 700)); // x e y diversi, per vedere l’ordine [lon, lat]
  assert.equal(criteri.length, 1);
  assert.equal(criteri[0].length, 1, 'un solo poligono');
  assert.equal(criteri[0][0].length, 1, 'un solo anello');
  assert.equal(criteri[0][0][0].length, 5, 'anello chiuso: quattro vertici più il primo ripetuto');
  assert.deepEqual(criteri[0][0][0], [[2.94, 6.94], [3.06, 6.94], [3.06, 7.06], [2.94, 7.06], [2.94, 6.94]]);
  assert.deepEqual(criteri[0][0][0][0], [2.94, 6.94], 'prima la longitudine (x), poi la latitudine (y)');
});

test('areaSottoClic: senza l’opzione il clic dà il riquadro come prima', () => {
  const m = mappaFinta();
  const criteri = [];
  const s = collegaStrumenti(m, { suCriterio: p => criteri.push(p), suMessaggio: () => {} });
  s.imposta('click');
  m.emetti('click', evento(500, 500));
  assert.deepEqual(criteri[0], [[[[4.94, 4.94], [5.06, 4.94], [5.06, 5.06], [4.94, 5.06], [4.94, 4.94]]]]);
});

test('senza modo attivo i clic non fanno nulla; imposta(null) stacca i gestori', () => {
  const m = mappaFinta();
  let n = 0;
  const s = collegaStrumenti(m, { suCriterio: () => n++, suMessaggio: () => {} });
  m.emetti('click', evento(1, 1));
  s.imposta('click');
  s.imposta(null);
  m.emetti('click', evento(1, 1));
  assert.equal(n, 0);
  assert.equal(s.modo(), null);
});

test('modo riquadro: trascinamento oltre 3 px → criterio; trascinamento minimo ignorato', () => {
  const m = mappaFinta();
  const criteri = [];
  const s = collegaStrumenti(m, { suCriterio: p => criteri.push(p), suMessaggio: () => {} });
  s.imposta('riquadro');
  m.emetti('mousedown', evento(100, 100));
  m.emetti('mousemove', evento(300, 300));
  m.emetti('mouseup', evento(300, 300));
  assert.equal(criteri.length, 1);
  assert.deepEqual(criteri[0][0][0][0], [1, 1], 'primo vertice del primo anello del primo poligono');
  m.emetti('mousedown', evento(100, 100));
  m.emetti('mouseup', evento(101, 101));
  assert.equal(criteri.length, 1);
});

test('modo poligono: clic aggiungono vertici, doppio clic chiude; con meno di 3 vertici avvisa', () => {
  const m = mappaFinta();
  const criteri = [];
  const messaggi = [];
  const s = collegaStrumenti(m, { suCriterio: p => criteri.push(p), suMessaggio: t => messaggi.push(t) });
  s.imposta('poligono');
  m.emetti('click', evento(0, 0));
  m.emetti('click', evento(400, 0));
  m.emetti('dblclick', evento(400, 0));
  assert.equal(criteri.length, 0);
  assert.equal(messaggi.length, 1);
  m.emetti('click', evento(0, 0));
  m.emetti('click', evento(400, 0));
  m.emetti('click', evento(400, 400));
  m.emetti('dblclick', evento(400, 400));
  assert.equal(criteri.length, 1);
  assert.equal(criteri[0][0][0].length, 4, 'tre vertici + chiusura');
});

test('annulla: butta via il poligono in corso', () => {
  const m = mappaFinta();
  const criteri = [];
  const s = collegaStrumenti(m, { suCriterio: p => criteri.push(p), suMessaggio: () => {} });
  s.imposta('poligono');
  m.emetti('click', evento(0, 0));
  m.emetti('click', evento(400, 0));
  m.emetti('click', evento(400, 400));
  s.annulla();
  m.emetti('dblclick', evento(400, 400));
  assert.equal(criteri.length, 0);
});

test('modo area: nessuna area sotto il clic → messaggio', () => {
  const m = mappaFinta();
  const messaggi = [];
  const s = collegaStrumenti(m, { suCriterio: () => assert.fail('non deve chiamarlo'), suMessaggio: t => messaggi.push(t) });
  s.imposta('area');
  m.emetti('click', evento(10, 10));
  assert.equal(messaggi.length, 1);
});

// --- l'area del clic sulla scheda «Edifici e collegamenti»: l'impronta dell'edificio invece del riquadro ---
const { areaEdificio } = await import('../../js/core/tabella/ui.js');

const poligono = (id, coordinate) => ({ id, geometry: { type: 'Polygon', coordinates: coordinate } });
const multi = (id, coordinate) => ({ id, geometry: { type: 'MultiPolygon', coordinates: coordinate } });

// mappa finta per areaEdificio: `pezzi` sono le feature in vista, `sotto` quelle sotto il puntatore
function mappaEdifici({ pezzi = [], sotto = null, strato = true, rotto = false } = {}) {
  return {
    getLayer: id => (strato && id === 'edifici-hit' ? { id } : undefined),
    queryRenderedFeatures: (a, b) => {
      if (rotto) throw new Error('strato non pronto');
      assert.deepEqual(b ?? a, { layers: ['edifici-hit'] }, 'interroga solo edifici-hit');
      return Array.isArray(a) ? (sotto ?? []) : pezzi; // puntatore [x, y] oppure tutta la vista
    },
  };
}

test('areaEdificio: tutti i pezzi in vista dello stesso edificio, anche tagliati dai tile, in anelli GeoJSON', () => {
  const a = riquadro([1, 1], [2, 2]);
  const b = riquadro([2, 1], [3, 2]); // secondo pezzo dello stesso edificio, dal tile accanto
  const altro = poligono(99, riquadro([5, 5], [6, 6]));
  const m = mappaEdifici({ pezzi: [poligono(7, a), altro, poligono(7, b)], sotto: [poligono(7, a)] });
  assert.deepEqual(areaEdificio(m, { x: 10, y: 10 }), [a, b], 'elenco piatto di anelli, senza l’edificio accanto');
});

test('areaEdificio: un multipoligono dà un anello per ogni parte', () => {
  const p1 = riquadro([1, 1], [2, 2]);
  const p2 = riquadro([4, 4], [5, 5]);
  const m = mappaEdifici({ pezzi: [multi(3, [p1, p2])], sotto: [multi(3, [p1, p2])] });
  assert.deepEqual(areaEdificio(m, { x: 0, y: 0 }), [p1, p2]);
});

test('areaEdificio: niente sotto il puntatore, strato assente o mappa che protesta → lista vuota (riquadro come oggi)', () => {
  const pezzi = [poligono(7, riquadro([1, 1], [2, 2]))];
  assert.deepEqual(areaEdificio(mappaEdifici({ pezzi }), { x: 0, y: 0 }), [], 'fuori dagli edifici');
  assert.deepEqual(areaEdificio(mappaEdifici({ strato: false }), { x: 0, y: 0 }), [], 'strato non ancora aggiunto');
  assert.deepEqual(areaEdificio(mappaEdifici({ pezzi, sotto: pezzi, rotto: true }), { x: 0, y: 0 }), []);
});
