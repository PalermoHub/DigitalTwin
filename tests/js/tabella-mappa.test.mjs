// tests/js/tabella-mappa.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { attiva, leggiVista, righeIn, poligoniArea, featureDaColonne } from '../../js/core/tabella/mappa.js';
import { riquadro } from '../../js/core/tabella/geom.js';

const sorgente = { id: 'col', strati: ['col-hit'], visibili: ['col-punti'], chiave: p => p.id };
const punto = (x, y, id) => ({ type: 'Feature', properties: { id }, geometry: { type: 'Point', coordinates: [x, y] } });

// mappa finta: strati con visibilità, e risposta fissa per queryRenderedFeatures
function mappaFinta({ strati = {}, risposte = {} } = {}) {
  return {
    getLayer: id => (id in strati ? { id } : undefined),
    getLayoutProperty: (id, p) => (p === 'visibility' ? strati[id] : undefined),
    queryRenderedFeatures: (a, b) => {
      const opzioni = b ?? a;
      return opzioni.layers.flatMap(l => risposte[l] ?? []);
    },
  };
}

test('attiva: serve lo strato hit e almeno uno strato visibile acceso', () => {
  assert.equal(attiva(mappaFinta({ strati: { 'col-hit': 'visible', 'col-punti': 'visible' } }), sorgente), true);
  assert.equal(attiva(mappaFinta({ strati: { 'col-hit': 'visible', 'col-punti': 'none' } }), sorgente), false);
  assert.equal(attiva(mappaFinta({ strati: { 'col-hit': 'visible', 'col-punti': undefined } }), sorgente), true, 'visibilità non impostata = visibile');
  assert.equal(attiva(mappaFinta({ strati: { 'col-punti': 'visible' } }), sorgente), false, 'manca lo strato hit');
});

test('leggiVista: righe deduplicate dalle feature in vista; errori di MapLibre → lista vuota', () => {
  const m = mappaFinta({ strati: { 'col-hit': 'visible', 'col-punti': 'visible' }, risposte: { 'col-hit': [punto(1, 1, 'a'), punto(1, 1, 'a'), punto(2, 2, 'b')] } });
  assert.equal(leggiVista(m, sorgente).length, 2);
  const rotta = { ...m, queryRenderedFeatures: () => { throw new Error('strato non pronto'); } };
  assert.deepEqual(leggiVista(rotta, sorgente), []);
});

test('righeIn: tiene le righe che toccano il criterio, anche solo con uno dei pezzi', () => {
  const righe = [
    { chiave: 'a', geometrie: [{ type: 'Point', coordinates: [5, 5] }] },
    { chiave: 'b', geometrie: [{ type: 'Point', coordinates: [50, 50] }] },
    { chiave: 'c', geometrie: [{ type: 'Point', coordinates: [60, 60] }, { type: 'Point', coordinates: [6, 6] }] },
  ];
  assert.deepEqual(righeIn(righe, [riquadro([0, 0], [10, 10])]).map(r => r.chiave), ['a', 'c']);
  assert.deepEqual(righeIn(righe, []), []);
});

test('poligoniArea: raccoglie tutti i pezzi dell’area con lo stesso valore, per livello', () => {
  const area = (Quartiere, coords) => ({ properties: { Quartiere, UPL: 'u1' }, geometry: { type: 'Polygon', coordinates: coords } });
  const q1a = area('Q1', riquadro([0, 0], [1, 1]));
  const q1b = area('Q1', riquadro([1, 0], [2, 1]));
  const q2 = area('Q2', riquadro([5, 5], [6, 6]));
  const m = mappaFinta({ strati: { 'confini-upl-fill': 'visible' }, risposte: { 'confini-upl-fill': [q1a, q1b, q2] } });
  // sotto il clic c'è q1a: la mappa finta risponde con tutti, quindi il primo trovato è q1a
  const pezzi = poligoniArea(m, { x: 1, y: 1 }, 'quartiere');
  assert.equal(pezzi.length, 2);
  assert.deepEqual(poligoniArea(mappaFinta(), { x: 1, y: 1 }, 'quartiere'), [], 'strato assente');
  assert.deepEqual(poligoniArea(m, { x: 1, y: 1 }, 'inesistente'), []);
});

test('leggiEsterni raggruppa gli strati dei layer aggiunti e legge il nome dai metadati', async () => {
  const { leggiEsterni } = await import('../../js/core/tabella/mappa.js');
  const mappa = { getStyle: () => ({ layers: [
    { id: 'miei-1a2b-fill', metadata: { dtNome: 'Ciclabili' } }, { id: 'miei-1a2b-line' }, { id: 'miei-1a2b-pt' },
    { id: 'rndt-zz-line' }, { id: 'rndt-raster' }, { id: 'colonnine-punti' },
  ] }) };
  const e = leggiEsterni(mappa);
  assert.equal(e.length, 2);
  assert.deepEqual(e[0], { id: 'miei-1a2b', nome: 'Ciclabili', strati: ['miei-1a2b-fill', 'miei-1a2b-line', 'miei-1a2b-pt'] });
  assert.equal(e[1].id, 'rndt-zz');
});

test('sorgente intera: legge il file una volta, elenca tutte le righe a prescindere dalla vista e toglie ciò che il filtro scarta', async () => {
  const { caricaIntera } = await import('../../js/core/tabella/mappa.js');
  const intera = { id: 'tutta', strati: ['t-hit'], visibili: ['t'], intera: 'x.geojson', chiave: p => p.id, filtro: p => p.tipo !== 'arco' };
  const dati = { features: [punto(1, 1, 'a'), punto(2, 2, 'b'), { type: 'Feature', properties: { id: 'c', tipo: 'arco' }, geometry: null }] };
  const m = mappaFinta({ strati: { 't-hit': 'visible', t: 'visible' } });
  assert.deepEqual(leggiVista(m, intera), [], 'prima della lettura la tabella è vuota');
  let letture = 0;
  const leggi = async file => { letture++; assert.equal(file, 'x.geojson'); return dati; };
  assert.equal(await caricaIntera(intera, leggi), true);
  assert.equal(await caricaIntera(intera, leggi), false);
  assert.equal(letture, 1);
  assert.deepEqual(leggiVista(m, intera).map(r => r.proprieta.id), ['a', 'b']);
});

test('sorgente intera: se la lettura fallisce si riprova alla richiesta successiva', async () => {
  const { caricaIntera } = await import('../../js/core/tabella/mappa.js');
  const intera = { id: 'rotta', strati: ['r-hit'], visibili: ['r'], intera: 'y.geojson', chiave: p => p.id };
  assert.equal(await caricaIntera(intera, async () => { throw new Error('rete'); }), false);
  assert.equal(await caricaIntera(intera, async () => ({ features: [punto(1, 1, 'a')] })), true);
});

test('featureDaColonne: un Point [lon, lat] per riga, proprietà per nome di colonna', () => {
  const f = featureDaColonne({ colonne: ['fid', 'lon', 'lat', 'altezza'], righe: [[7, 13.36, 38.11, 9]] });
  assert.equal(f.length, 1);
  assert.deepEqual(f[0].geometry, { type: 'Point', coordinates: [13.36, 38.11] });
  assert.deepEqual(f[0].properties, { fid: 7, lon: 13.36, lat: 38.11, altezza: 9 });
});

test('il file a colonne passa da caricaIntera a leggiVista', async () => {
  const { caricaIntera } = await import('../../js/core/tabella/mappa.js');
  const s = { id: 'prova-colonne', intera: 'x.json', chiave: p => p.fid };
  await caricaIntera(s, async () => ({ colonne: ['fid', 'lon', 'lat', 'altezza'], righe: [[7, 13.36, 38.11, 9]] }));
  const [riga] = leggiVista({}, s);
  assert.equal(riga.proprieta.altezza, 9);
  assert.deepEqual(riga.geometrie[0], { type: 'Point', coordinates: [13.36, 38.11] });
});

test('leggiVista su una sorgente intera restituisce lo stesso array tra chiamate', async () => {
  const { caricaIntera } = await import('../../js/core/tabella/mappa.js');
  const intera = { id: 'ferma', strati: ['f-hit'], visibili: ['f'], intera: 'x.geojson', chiave: p => p.id };
  await caricaIntera(intera, async () => ({ colonne: ['fid', 'lon', 'lat', 'altezza'], righe: [[7, 13.36, 38.11, 9]] }));
  assert.strictEqual(leggiVista(mappaFinta(), intera), leggiVista(mappaFinta(), intera));
});

test('un file senza features né righe è un errore di caricamento, non una tabella vuota', async () => {
  const { caricaIntera } = await import('../../js/core/tabella/mappa.js');
  const s = { id: 'vuoto', strati: ['v-hit'], visibili: ['v'], intera: 'z.json', chiave: p => p.id };
  await assert.rejects(caricaIntera(s, async () => ({ foo: 1 })));
});
