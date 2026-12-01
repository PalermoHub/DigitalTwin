// tests/js/tabella-sorgenti.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SORGENTI, sorgentePer, LIMITE_RIGHE, MAX_DOM } from '../../js/core/tabella/sorgenti.js';

const radice = new URL('../../', import.meta.url);
const it = JSON.parse(readFileSync(new URL('js/locales/it.json', radice), 'utf8'));
const en = JSON.parse(readFileSync(new URL('js/locales/en.json', radice), 'utf8'));

test('ogni sorgente ha strati, strati visibili, nome, fonte e colore', () => {
  assert.ok(SORGENTI.length >= 6);
  for (const s of SORGENTI) {
    assert.ok(s.id && s.strati.length && s.visibili.length, s.id);
    assert.ok(s.nome && !s.nome.startsWith('tabella.'), `nome non tradotto: ${s.id}`);
    assert.ok(s.fonte && !s.fonte.startsWith('tabella.'), `fonte non tradotta: ${s.id}`);
    assert.match(s.colore, /^#[0-9a-f]{6}$/i);
    assert.equal(typeof s.esporta, 'boolean');
    assert.equal(typeof s.approssimata, 'boolean');
  }
  assert.equal(new Set(SORGENTI.map(s => s.id)).size, SORGENTI.length, 'id univoci');
});

test('chiave: colonnine e fermate per id, catasto per foglio e particella (anche con il refuso Paricella), assenti → null', () => {
  assert.equal(sorgentePer('colonnine').chiave({ id: 'IT*X' }), 'IT*X');
  assert.equal(sorgentePer('fermate').chiave({ id: '12' }), '12');
  assert.equal(sorgentePer('catasto').chiave({ Foglio: 7, Paricella: 12 }), '7/12');
  assert.equal(sorgentePer('catasto').chiave({}), null);
  assert.equal(sorgentePer('incidenti').chiave, undefined);
});

test('i layer da PMTiles segnalano la geometria approssimata, i GeoJSON no', () => {
  assert.equal(sorgentePer('catasto').approssimata, true);
  assert.equal(sorgentePer('incidenti').approssimata, true);
  assert.equal(sorgentePer('scuole').approssimata, false);
});

test('export acceso per tutte le sorgenti (incidenti e strade: open data del Comune, CC BY 4.0)', () => {
  for (const s of SORGENTI) assert.equal(s.esporta, true, s.id);
});

test('limiti', () => {
  assert.ok(LIMITE_RIGHE >= MAX_DOM && MAX_DOM >= 500);
});

test('tutte le chiavi tabella.* hanno italiano e inglese', () => {
  const chiavi = Object.keys(it).filter(k => k.startsWith('tabella.') || k === 'html.btn.tabella' || k === 'tab.tabella');
  assert.ok(chiavi.length > 30, 'dizionari non aggiornati');
  for (const k of chiavi) assert.ok(k in en, `manca in en.json: ${k}`);
});

test('confini: cinque sorgenti con chiave stabile e colonne di partenza', () => {
  for (const id of ['circoscrizioni', 'quartieri', 'upl', 'amap-distretti', 'sezioni']) assert.ok(sorgentePer(id)?.colonne?.length, id);
  assert.equal(sorgentePer('circoscrizioni').chiave({ Circoscrizione: 'I' }), 'I');
  assert.equal(sorgentePer('quartieri').chiave({ Circoscrizione: 'I', Quartiere: 'Tribunali' }), 'I/Tribunali');
  assert.equal(sorgentePer('quartieri').chiave({}), null);
  assert.equal(sorgentePer('upl').chiave({ Quartiere: 'Q', UPL: 'U' }), 'Q/U');
  assert.equal(sorgentePer('amap-distretti').chiave({ DISTRETTO: 'ZEN' }), 'ZEN');
  assert.equal(sorgentePer('sezioni').chiave({ SEZ21_ID: 820530000004 }), 820530000004);
  assert.equal(sorgentePer('amap-distretti').approssimata, false);
});

test('layer tematici: chiavi e filtri delle sorgenti aggiunte dopo il primo rilascio', () => {
  assert.equal(sorgentePer('incendi').chiave({ anno: 2023, id: 7 }), '2023/7');
  assert.equal(sorgentePer('civici').chiave({ PROGRESSIVO_SNC: 5 }), 5);
  assert.equal(sorgentePer('isole-calore').chiave({ sez: 99 }), 99);
  assert.equal(sorgentePer('trasporto-bus').filtro({ tipo: 'bus' }), true);
  assert.equal(sorgentePer('trasporto-bus').filtro({ tipo: 'tram' }), false);
  assert.equal(sorgentePer('trasporto-tram').filtro({ tipo: 'tram' }), true);
  for (const id of ['monumenti', 'alberi', 'fontanelle', 'omi', 'prg', 'prg-ppe', 'vincoli-areali', 'vincoli-lineari', 'popolazione']) assert.ok(sorgentePer(id), id);
});

test('registraSorgenti aggiunge una sola volta', async () => {
  const { registraSorgenti, SORGENTI: tutte } = await import('../../js/core/tabella/sorgenti.js');
  const n = tutte.length;
  const nuova = { id: 'prova-x', nome: 'x', strati: ['a'], visibili: ['b'], fonte: 'f', colore: '#000000', esporta: true, approssimata: false };
  registraSorgenti([nuova, nuova]);
  assert.equal(tutte.length, n + 1);
  tutte.pop();
});

test('layer esterni: entrano, si rinominano e escono senza toccare quelli del progetto', async () => {
  const { sincronizzaEsterne, SORGENTI: tutte } = await import('../../js/core/tabella/sorgenti.js');
  const base = tutte.length;
  let r = sincronizzaEsterne([{ id: 'miei-ab', nome: 'Ciclabili', strati: ['miei-ab-fill', 'miei-ab-line', 'miei-ab-pt'] }]);
  assert.equal(r.entrate.length, 1);
  assert.equal(tutte.length, base + 1);
  assert.deepEqual(tutte.at(-1).visibili, ['miei-ab-fill', 'miei-ab-line', 'miei-ab-pt']);
  assert.equal(tutte.at(-1).esterna, true);
  r = sincronizzaEsterne([{ id: 'miei-ab', nome: 'Piste', strati: ['miei-ab-line'] }]);
  assert.equal(r.entrate.length, 0);
  assert.equal(tutte.at(-1).nome, 'Piste');
  r = sincronizzaEsterne([]);
  assert.deepEqual(r.uscite, ['miei-ab']);
  assert.equal(tutte.length, base);
});

test('immobili dichiarati al MEF: edifici e punti, chiave stabile, colonne piatte (non il JSON dei beni)', () => {
  const s = sorgentePer('mef-immobili');
  assert.deepEqual(s.strati, ['mef-immobili-hit', 'mef-immobili-hit-punti']);
  assert.deepEqual(s.visibili, ['mef-immobili-fill', 'mef-immobili-linea', 'mef-immobili-terreno', 'mef-immobili-terreno-linea', 'mef-immobili-punti']);
  assert.equal(s.approssimata, false);
  assert.ok(s.colonne.includes('tipologia') && s.colonne.includes('n_beni') && s.colonne.includes('localizzazione') && !s.colonne.includes('beni'));
  assert.equal(s.chiave({ id_edificio: 12, id_bene: 'x' }), 12);
  assert.equal(s.chiave({ id_poligono: 'P7', id_edificio: 12 }), 'P7');
  assert.equal(s.chiave({ id_bene: 'x' }), 'x');
  assert.equal(s.chiave({}), null);
});

test('peba: strati hit e disegnati', () => {
  const s = sorgentePer('peba');
  assert.deepEqual(s.strati, ['peba-hit', 'peba-hit-punti']);
  assert.deepEqual(s.visibili, ['peba-fill', 'peba-linea', 'peba-punti']);
});

test('pendolarismo: nodi (Palermo e comuni) come strato hit, chiave dal codice ISTAT', () => {
  const s = sorgentePer('pendolarismo');
  assert.deepEqual(s.strati, ['pendolarismo-hit']);
  assert.deepEqual(s.visibili, ['pendolarismo-archi', 'pendolarismo-nodi', 'pendolarismo-palermo']);
  assert.equal(s.chiave({ codice: '082049' }), '082049');
  assert.equal(s.chiave({}), null);
});

test('edifici: sorgente a colonne a richiesta, tutta la tabella e punto interno (non l’impronta)', () => {
  const s = sorgentePer('edifici');
  assert.equal(s.id, 'edifici');
  assert.deepEqual(s.strati, ['edifici-hit']);
  assert.deepEqual(s.visibili, ['edifici-2d', 'edifici-3d']);
  assert.equal(s.intera, 'grafo/tabella_edifici.json');
  assert.equal(s.aRichiesta, true);
  assert.equal(s.tutteLeRighe, true);
  assert.equal(s.approssimata, false);
  assert.equal(s.puntoInterno, true);
  assert.equal(s.esporta, true);
  assert.equal(typeof s.chiave, 'function');
  assert.equal(s.chiave({ fid: 123 }), 123);
});

let metaGrafo;
try { metaGrafo = JSON.parse(readFileSync(new URL('../../dati/grafo/meta.json', import.meta.url), 'utf8')); } catch { metaGrafo = null; }

test('tabella.fonte.grafo cita ogni fonte e licenza di dati/grafo/meta.json, con Agenzia delle Entrate e CC BY 4.0', { skip: metaGrafo ? false : 'dati/grafo/meta.json non è ancora in git (arriva al Task 13)' }, () => {
  for (const [chiave, voce] of Object.entries(metaGrafo.fonti ?? {})) {
    assert.ok(it['tabella.fonte.grafo'].includes(voce.fonte), `${chiave}: fonte non citata (it)`);
    assert.ok(it['tabella.fonte.grafo'].includes(voce.licenza), `${chiave}: licenza non citata (it)`);
    assert.ok(en['tabella.fonte.grafo'].includes(voce.licenza), `${chiave}: licenza non citata (en)`);
  }
  assert.match(it['tabella.fonte.grafo'], /Agenzia delle Entrate/);
  assert.match(en['tabella.fonte.grafo'], /Agenzia delle Entrate/);
  assert.match(it['tabella.fonte.grafo'], /CC BY 4\.0/);
  assert.match(en['tabella.fonte.grafo'], /CC BY 4\.0/);
});

test('pendolarismo: la tabella legge il file intero (342 righe), non solo i comuni in vista, e scarta gli archi', () => {
  const s = sorgentePer('pendolarismo');
  assert.equal(s.intera, 'pendolarismo/pendolarismo.geojson');
  assert.equal(s.filtro({ tipo: 'arco' }), false);
  assert.equal(s.filtro({ tipo: 'comune' }), true);
});

test('progetti PNRR: un punto per CUP, chiave dal CUP, importi e posizione tra le colonne', () => {
  const s = sorgentePer('pnrr');
  assert.deepEqual(s.strati, ['pnrr-hit']);
  assert.deepEqual(s.visibili, ['pnrr-punti']);
  assert.equal(s.chiave({ cup: 'B71C23000340006' }), 'B71C23000340006');
  assert.equal(s.chiave({}), null);
  assert.ok(['cup', 'titolo', 'missione', 'stato', 'pnrr', 'precisione'].every(c => s.colonne.includes(c)));
  assert.equal(s.approssimata, false);
});

test('opere pubbliche: un punto per CUP, chiave dal CUP, titolare, fase e costi tra le colonne', () => {
  const s = sorgentePer('opere');
  assert.deepEqual(s.strati, ['opere-hit']);
  assert.deepEqual(s.visibili, ['opere-punti']);
  assert.equal(s.chiave({ cup: 'D76E18000090001' }), 'D76E18000090001');
  assert.equal(s.chiave({}), null);
  assert.ok(['cup', 'titolo', 'titolare', 'stato', 'fase', 'settore', 'costo_previsto', 'precisione'].every(c => s.colonne.includes(c)));
  assert.equal(s.collegamenti.cup('X1'), 'https://opencup.gov.it/portale/progetto/-/cup/X1');
  assert.equal(s.approssimata, false);
});

test('piano triennale: tre strati hit (punti, linee, poligoni), chiave dal codice, importo e annualità tra le colonne', () => {
  const s = sorgentePer('piano-triennale');
  assert.deepEqual(s.strati, ['piano-triennale-hit-punti', 'piano-triennale-hit-linee', 'piano-triennale-hit-poli']);
  assert.deepEqual(s.visibili, ['piano-triennale-punti', 'piano-triennale-linee', 'piano-triennale-poli']);
  assert.equal(s.chiave({ cod: '01-01_003' }), '01-01_003');
  assert.equal(s.chiave({}), null);
  assert.ok(['cod', 'titolo', 'settore_nome', 'annualita', 'importo', 'cup'].every(c => s.colonne.includes(c)));
  assert.equal(s.collegamenti.cup('X1'), 'https://www.opencup.gov.it/portale/progetto/-/cup/X1');
});
