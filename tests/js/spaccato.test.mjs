import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RAGGIO, limitaRaggio, inMetri, daMetri, zoomPer, riquadro, elementi, suTaglio, nastro, chiaveElemento, CON_DATI } from '../../js/spaccato/modello.js';

const centro = { lng: 13.36, lat: 38.115 };
const vicino = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
// quadrato di lato `l` metri centrato in (x, y) metri dal centro
const quadrato = (x, y, l) => [[[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]
  .map(([a, b]) => { const p = daMetri([x + a * l / 2, y + b * l / 2], centro); return [p.lng, p.lat]; })];
const feature = (props, coordinates, type = 'Polygon', sorgente = 'zto') => ({ properties: props, sourceLayer: sorgente, geometry: { type, coordinates } });
const fid = f => f.properties.fid;

test('raggio: nei limiti, e il valore iniziale se non è un numero', () => {
  assert.equal(limitaRaggio(10), 50);
  assert.equal(limitaRaggio(5000), 1000);
  assert.equal(limitaRaggio('300'), 300);
  assert.equal(limitaRaggio('boh'), RAGGIO.iniziale);
});

test('metri e gradi: andata e ritorno', () => {
  const [, y] = inMetri([13.361, 38.116], centro);
  vicino(y, 111.32, 0.1);
  const p = daMetri(inMetri([13.361, 38.116], centro), centro);
  vicino(p.lng, 13.361, 1e-9);
  vicino(p.lat, 38.116, 1e-9);
});

test('zoom: il diametro occupa il lato in pixel', () => {
  const z = zoomPer(38.115, 250, 1200);
  const mpp = 40075016.686 * Math.cos(38.115 * Math.PI / 180) / (512 * 2 ** z);
  vicino(mpp * 1200, 500, 0.001);
});

test('riquadro: contiene il cerchio', () => {
  const [[o, s], [e, n]] = riquadro(centro, 100);
  vicino(inMetri([o, s], centro)[0], -100);
  vicino(inMetri([e, n], centro)[1], 100);
});

test('elementi: i frammenti con lo stesso fid diventano un elemento', () => {
  const r = elementi([feature({ fid: 7 }, quadrato(0, 0, 20)), feature({ fid: 7 }, quadrato(20, 0, 20))], { centro, raggio: 100, chiave: fid });
  assert.equal(r.length, 1);
  assert.equal(r[0].parti.length, 2);
});

test('elementi: senza chiave non si fondono, ma i doppioni identici sì', () => {
  const a = feature({}, quadrato(0, 0, 20)), b = feature({}, quadrato(40, 0, 20));
  const r = elementi([a, b, structuredClone(a)], { centro, raggio: 100, chiave: fid });
  assert.equal(r.length, 2);
  assert.equal(r.reduce((n, e) => n + e.parti.length, 0), 2);
});

test('elementi: lo stesso fid in livelli diversi resta distinto', () => {
  const r = elementi([feature({ fid: 1 }, quadrato(0, 0, 20)), feature({ fid: 1 }, quadrato(0, 0, 20), 'Polygon', 'ns')], { centro, raggio: 100, chiave: fid });
  assert.equal(r.length, 2);
});

test('elementi: fuori dal cerchio si scarta, chi lo contiene resta', () => {
  const r = elementi([feature({ fid: 1 }, quadrato(500, 500, 20)), feature({ fid: 2 }, quadrato(0, 0, 2000))], { centro, raggio: 100, chiave: fid });
  assert.deepEqual(r.map(e => e.chiave), ['zto:2']);
});

test('elementi: multipoligoni, linee e punti; i grandi prima', () => {
  const p = daMetri([0, 0], centro), q = daMetri([30, 0], centro);
  const r = elementi([
    feature({ fid: 1 }, [quadrato(0, 0, 10), quadrato(30, 0, 10)], 'MultiPolygon'),
    feature({ fid: 2 }, quadrato(0, 0, 80)),
    feature({ fid: 3 }, [[p.lng, p.lat], [q.lng, q.lat]], 'LineString'),
    feature({ fid: 4 }, [p.lng, p.lat], 'Point'),
  ], { centro, raggio: 100, chiave: fid });
  assert.equal(r[0].chiave, 'zto:2');
  assert.equal(r.find(e => e.chiave === 'zto:1').parti.length, 2);
  assert.equal(r.find(e => e.chiave === 'zto:3').parti[0].tipo, 'linea');
  assert.equal(r.find(e => e.chiave === 'zto:4').parti[0].tipo, 'punto');
});

test('chiave: foglio e particella, poi fid, poi id', () => {
  assert.equal(chiaveElemento({ properties: { Foglio: 3, Paricella: 12, fid: 9 } }), '3/12');
  assert.equal(chiaveElemento({ properties: { fid: 9 }, id: 2 }), 9);
  assert.equal(chiaveElemento({ properties: {}, id: 2 }), 2);
  assert.equal(chiaveElemento({ properties: {} }), undefined);
});

test('tagli dei tile: i tratti lungo un meridiano o un parallelo non si disegnano', () => {
  assert.equal(suTaglio([10, 0], [10, 25]), true);
  assert.equal(suTaglio([0, -4], [30, -4]), true);
  assert.equal(suTaglio([0, 0], [10, 0.4]), false);
});

test('nastro: un segmento diventa due triangoli larghi quanto richiesto', () => {
  const v = nastro([[[0, 0], [10, 0]]], 2);
  assert.equal(v.length, 18);
  const z = v.filter((_, i) => i % 3 === 2);
  assert.equal(Math.max(...z) - Math.min(...z), 2);
  assert.deepEqual(nastro([[[1, 1], [1, 1]]], 2), []);
});

test('PRG e vincoli mostrano immagine e dati insieme', () => {
  assert.deepEqual(Object.keys(CON_DATI), ['prg', 'vincoli']);
});

test('i moduli sono quelli della mappa principale', () => {
  const leggi = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
  const app = leggi('js/app.js'), qui = leggi('js/spaccato/moduli.js');
  for (const re of [/^(?:export )?const MODULI = (.*);$/m, /^(?:export )?const DIFFERITI = (.*);$/m]) assert.equal(qui.match(re)[1], app.match(re)[1]);
});

test('elementi: il volume (altezza e colore del layer estruso) resta sull\'elemento', () => {
  const f = { ...feature({ fid: 9 }, quadrato(0, 0, 20)), volume: { altezza: 12, base: 0, colore: '#123456', opacita: 0.85 } };
  assert.deepEqual(elementi([f], { centro, raggio: 100, chiave: fid })[0].volume, f.volume);
});

test('separazione: il cursore arriva a zero, dischi sovrapposti', () => {
  const html = readFileSync(new URL('../../spaccato.html', import.meta.url), 'utf8');
  assert.match(html, /id="sp-esplodi" min="0"/);
});
