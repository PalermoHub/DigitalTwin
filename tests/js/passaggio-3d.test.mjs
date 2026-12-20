import { test } from 'node:test';
import assert from 'node:assert/strict';
import { raggioDaVista, perPila, salvaPassaggio, leggiAndata, segnaRitorno, leggiRitorno } from '../../js/core/passaggio-3d.js';

const memoria = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const rotta = { getItem() { throw 0; }, setItem() { throw 0; }, removeItem() { throw 0; } };
const STATO = { c: [13.36, 38.11, 17, 30, 45], a: ['catasto'], t: 1, b: 'osm', z: { circ: 'I' }, h: {}, s: { x: 1 } };
const vista = { raggio: 200, ampia: false };

test('raggio: metà del lato corto, nei limiti', () => {
  assert.deepEqual(raggioDaVista({ lat: 38.115, zoom: 17, larghezza: 1200, altezza: 800 }), { raggio: 190, ampia: false });
  assert.deepEqual(raggioDaVista({ lat: 38.115, zoom: 12, larghezza: 1200, altezza: 800 }), { raggio: 1000, ampia: true });
  assert.equal(raggioDaVista({ lat: 38.115, zoom: 21, larghezza: 400, altezza: 400 }).raggio, 50);
});

test('perPila: solo layer, opacità, filtri e zona; vista diritta', () => {
  assert.deepEqual(perPila(STATO), { c: [13.36, 38.11, 17, 0, 0], a: ['catasto'], z: { circ: 'I' } });
});

test('andata: si legge una volta sola', () => {
  const s = memoria();
  assert.equal(salvaPassaggio(s, STATO, vista), true);
  const letto = leggiAndata(s);
  assert.equal(letto.raggio, 200);
  assert.deepEqual(letto.stato, perPila(STATO));
  assert.equal(leggiAndata(s), null);
});

test('ritorno: col segno o con «Indietro», mai a un ricaricamento', () => {
  const s = memoria();
  salvaPassaggio(s, STATO, vista);
  assert.equal(leggiRitorno(s, 'reload'), null);
  assert.equal(leggiRitorno(s, 'back_forward'), null); // già consumato
  salvaPassaggio(s, STATO, vista); segnaRitorno(s);
  const r = leggiRitorno(s, 'navigate');
  assert.deepEqual(r.c, STATO.c);
  assert.equal(r.t, undefined);
  salvaPassaggio(s, STATO, vista);
  assert.ok(leggiRitorno(s, 'back_forward'));
});

test('sessionStorage bloccato o assente: niente eccezioni', () => {
  for (const s of [rotta, null]) {
    assert.equal(salvaPassaggio(s, STATO, vista), false);
    assert.equal(leggiAndata(s), null);
    assert.equal(leggiRitorno(s, 'back_forward'), null);
    segnaRitorno(s);
  }
});

test('la mappa collega il tasto allo Spaccato e non più la scena di «Strati in 3D»', async () => {
  const app = (await import('node:fs')).readFileSync(new URL('../../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /collegaTasto3d\(map, \[/);
  assert.doesNotMatch(app, /collegaStrati3d/);
  assert.match(app, /leggiRitorno\(/);
  assert.match(app, /scartaRitorno\(/);
});

test('riapplicando uno stato con la vista, il Live Zoom resta fermo: non deve spostare la mappa', async () => {
  const { applica } = await import('../../js/core/condivisione-stato.js');
  const { liveZoomAttivo, impostaLiveZoom } = await import('../../js/core/live-zoom.js');
  const prima = globalThis.document;
  globalThis.document = { dispatchEvent() {} };
  try {
    impostaLiveZoom(true);
    const visti = [];
    const casella = { id: 'strato-edifici3d', checked: true, disabled: false, dataset: {}, dispatchEvent: () => visti.push(liveZoomAttivo()) };
    const doc = { getElementById: () => null, querySelectorAll: s => (s.startsWith('input[id^="strato-"]') ? [casella] : []), querySelector: () => null, documentElement: { dataset: {} } };
    applica({ a: [], c: [13.36, 38.11, 17, 30, 45] }, doc, { jumpTo() {} });
    assert.deepEqual(visti, [false]);
    assert.equal(liveZoomAttivo(), true);
  } finally { globalThis.document = prima; }
});

test('il tasto conta solo gli strati: le caselle dei filtri di legenda non lo tengono acceso', async () => {
  const tasto = (await import('node:fs')).readFileSync(new URL('../../js/core/tasto-3d.js', import.meta.url), 'utf8');
  assert.match(tasto, /querySelectorAll\('input\[id\^="strato-"\]:checked'\)/);
});
