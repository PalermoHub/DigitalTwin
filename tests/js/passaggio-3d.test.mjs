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

const leggi = async f => (await import('node:fs')).readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

test('un link «Condividi» resta nell’indirizzo tra mappa e Spaccato', async () => {
  const { conLink } = await import('../../js/core/passaggio-3d.js');
  assert.equal(conLink('spaccato.html', '?v=abc_-1&x=2'), 'spaccato.html?v=abc_-1');
  assert.equal(conLink('mappa.html', '?scheda=1'), 'mappa.html');
  assert.match(await leggi('js/core/tasto-3d.js'), /conLink\('spaccato\.html', location\.search\)/);
  const pagina = await leggi('js/spaccato-pagina.js');
  assert.match(pagina, /await preparaCondivisione\(window\)/);
  assert.match(pagina, /conLink\('mappa\.html', location\.search\)/);
});

test('al ritorno: il ritorno vince sul link, e i layer aggiunti si riallineano quando sono arrivati', async () => {
  const app = await leggi('js/app.js');
  assert.match(app, /ritorno \?\? condivisione\.stato/);
  assert.match(app, /esterni\.then\(\(\) => applicaEsterni\(ritorno\.a, document\)\)/);
  const { applicaEsterni } = await import('../../js/core/condivisione-stato.js');
  const eventi = [];
  const casella = (id, checked) => ({ id: `strato-${id}`, checked, disabled: false, dataset: {}, dispatchEvent: () => eventi.push(id) });
  const caselle = [casella('rndt-1', true), casella('miei-2', false), casella('catasto', true)];
  applicaEsterni(['miei-2'], { querySelectorAll: () => caselle });
  assert.deepEqual(caselle.map(c => c.checked), [false, true, true]);
  assert.deepEqual(eventi, ['rndt-1', 'miei-2']);
});

test('arrivando dalla mappa «Apri gli strati» aspetta lo stato, e un modulo bloccato non lo ferma', async () => {
  const pagina = await leggi('js/spaccato-pagina.js');
  assert.match(pagina, /apri\.disabled = inArrivo;/);
  assert.match(pagina, /apri\.disabled = inArrivo \|\| !areaPronta\(\)/);
  assert.match(pagina, /Promise\.race\(\[pronta,/);
});

const nuovaMemoria = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const cronologia = () => ({ state: null, replaceState(s) { this.state = s; } });

test('ricaricando lo Spaccato, o tornandoci, arrivo e ritorno restano nella voce di cronologia', async () => {
  const { leggiArrivo } = await import('../../js/core/passaggio-3d.js');
  const s = nuovaMemoria(), h = cronologia();
  salvaPassaggio(s, { a: ['catasto'], c: [13, 38, 17, 0, 0] }, { raggio: 200, ampia: false });
  const primo = leggiArrivo(s, h);
  assert.deepEqual(primo.passaggio.stato.a, ['catasto']);
  const dopo = leggiArrivo(s, h); // ricarica: lo storage dell'andata è già consumato
  assert.deepEqual(dopo.passaggio.stato.a, ['catasto']);
  // la mappa consuma il ritorno; un secondo «Torna alla mappa» lo ritrova
  segnaRitorno(s, dopo.ritorno);
  assert.deepEqual(leggiRitorno(s, 'navigate').a, ['catasto']);
  segnaRitorno(s, dopo.ritorno);
  assert.deepEqual(leggiRitorno(s, 'navigate').a, ['catasto']);
});

test('aperto senza passaggio, o con lo storage bloccato: niente arrivo e niente eccezioni', async () => {
  const { leggiArrivo } = await import('../../js/core/passaggio-3d.js');
  assert.equal(leggiArrivo(nuovaMemoria(), cronologia()), null);
  assert.equal(leggiArrivo(null, null), null);
  segnaRitorno(null, '{}');
});

test('se il salvataggio fallisce lo Spaccato lo dice, e l’avviso dalla mappa non parla di «link»', async () => {
  assert.match(await leggi('js/core/tasto-3d.js'), /perso=1/);
  const pagina = await leggi('js/spaccato-pagina.js');
  assert.match(pagina, /spaccato\.passaggioPerso/);
  assert.match(pagina, /passaggio \? 'app\.passaggio\.ignorati' : 'app\.link\.ignorati'/);
  assert.match(await leggi('js/app.js'), /ritorno \? 'app\.passaggio\.ignorati' : 'app\.link\.ignorati'/);
  assert.match(pagina, /history\.replaceState\(history\.state, '', url\)/);
});
