import test from 'node:test';
import assert from 'node:assert/strict';
import { creaAnalisi, filtroEvidenza, filtroEvidenzaChiave } from '../../js/core/analisi-territorio.js';

const DATI = { zone: {
  citta: { scuole: { n: 270, tipi: { 'Asilo nido': 26 } } },
  circ: { IV: { scuole: { n: 45, tipi: { 'Asilo nido': 2 } } } },
  quart: {}, upl: {},
} };

function ambiente(opzioni = {}) {
  const e = { chiamate: [], viste: [], caricamenti: 0, zona: { livello: '', chiave: '' } };
  e.analisi = creaAnalisi({
    imposta: (...a) => e.chiamate.push(['imposta', ...a]),
    corrente: () => e.zona,
    caricaDati: opzioni.caricaDati ?? (async () => { e.caricamenti++; return DATI; }),
    mostraConfini: livello => e.chiamate.push(['mostra', livello]),
    ripristinaConfini: () => e.chiamate.push(['ripristina']),
    aggiorna: v => e.viste.push(v),
  });
  return e;
}
const ultima = e => e.viste.at(-1);

test('accendere mostra i confini delle circoscrizioni e, a dati arrivati, le schede degli strati accesi', async () => {
  const e = ambiente();
  e.analisi.suStrati(new Set(['scuole']));
  await e.analisi.accendi();
  assert.deepEqual(e.chiamate[0], ['mostra', 'circ']);
  assert.equal(ultima(e).acceso, true);
  assert.deepEqual(ultima(e).schede.map(s => s.id), ['scuole']);
  assert.equal(ultima(e).schede[0].righe[0].valore, 270);
});

test('clic sulla radice: scende alla circoscrizione cliccata', async () => {
  const e = ambiente();
  await e.analisi.accendi();
  e.analisi.suClic('circ', { Circoscrizione: 'IV' });
  assert.deepEqual(e.chiamate.at(-1), ['imposta', 'circ', 'IV']);
});

test('clic dentro una circoscrizione: scende al quartiere, ma non a uno di un\'altra circoscrizione', async () => {
  const e = ambiente();
  await e.analisi.accendi();
  e.zona = { livello: 'circ', chiave: 'IV' };
  e.analisi.suCambioZona(e.zona);
  e.analisi.suClic('quart', { Circoscrizione: 'I', Quartiere: 'Tribunali-Castellammare' });
  assert.equal(e.chiamate.filter(c => c[0] === 'imposta').length, 0);
  e.analisi.suClic('quart', { Circoscrizione: 'IV', Quartiere: 'Altarello' });
  assert.deepEqual(e.chiamate.at(-1), ['imposta', 'quart', 'IV|Altarello']);
});

test('a livello UPL non si scende oltre', async () => {
  const e = ambiente();
  await e.analisi.accendi();
  e.analisi.suCambioZona({ livello: 'upl', chiave: 'IV|Altarello|Altarello - Tasca Lanza' });
  e.analisi.suClic('upl', { Circoscrizione: 'IV', Quartiere: 'Altarello', UPL: 'Altarello - Tasca Lanza' });
  assert.equal(e.chiamate.filter(c => c[0] === 'imposta').length, 0);
});

test('cambio di zona: percorso e schede della nuova zona; uno strato senza dati nella zona non rompe nulla', async () => {
  const e = ambiente();
  e.analisi.suStrati(new Set(['scuole', 'colonnine']));
  await e.analisi.accendi();
  e.analisi.suCambioZona({ livello: 'circ', chiave: 'IV' });
  assert.deepEqual(ultima(e).percorso.map(v => v.chiave), ['', 'IV']);
  assert.equal(ultima(e).schede[0].righe[0].valore, 45);
});

test('strato acceso dopo la discesa: la sua scheda compare subito', async () => {
  const e = ambiente();
  await e.analisi.accendi();
  e.analisi.suCambioZona({ livello: 'circ', chiave: 'IV' });
  assert.equal(ultima(e).schede.length, 0);
  e.analisi.suStrati(new Set(['scuole']));
  assert.deepEqual(ultima(e).schede.map(s => s.id), ['scuole']);
});

test('accendendo con una zona già scelta si parte da quella', async () => {
  const e = ambiente();
  e.zona = { livello: 'circ', chiave: 'IV' };
  await e.analisi.accendi();
  assert.deepEqual(ultima(e).percorso.map(v => v.chiave), ['', 'IV']);
  assert.deepEqual(e.chiamate[0], ['mostra', 'quart']);
});

test('spegnere ripristina confini e filtro di zona', async () => {
  const e = ambiente();
  await e.analisi.accendi();
  e.analisi.spegni();
  assert.ok(e.chiamate.some(c => c[0] === 'ripristina'));
  assert.deepEqual(e.chiamate.at(-1), ['imposta', 'circ', '', false]);
  assert.equal(ultima(e).acceso, false);
  e.analisi.suClic('circ', { Circoscrizione: 'IV' }); // spento: il clic non fa nulla
  assert.equal(e.chiamate.filter(c => c[0] === 'imposta').length, 1);
});

test('dati non scaricabili: messaggio d\'errore e l\'interruttore si può spegnere', async () => {
  const e = ambiente({ caricaDati: async () => { throw new Error('404'); } });
  await e.analisi.accendi();
  assert.equal(ultima(e).errore, true);
  assert.equal(ultima(e).acceso, true);
  e.analisi.spegni();
  assert.equal(ultima(e).acceso, false);
});

test('filtroEvidenza: circoscrizione, quartiere e UPL si riconoscono dalle proprietà della feature', () => {
  assert.deepEqual(filtroEvidenza('circ', { Circoscrizione: 'IV' }), ['==', ['get', 'Circoscrizione'], 'IV']);
  assert.deepEqual(filtroEvidenza('quart', { Circoscrizione: 'IV', Quartiere: 'Altarello' }),
    ['all', ['==', ['get', 'Circoscrizione'], 'IV'], ['==', ['get', 'Quartiere'], 'Altarello']]);
  assert.deepEqual(filtroEvidenza('upl', { Circoscrizione: 'IV', Quartiere: 'Altarello', UPL: 'Altarello - Tasca Lanza' }),
    ['all', ['==', ['get', 'Circoscrizione'], 'IV'], ['==', ['get', 'Quartiere'], 'Altarello'], ['==', ['get', 'UPL'], 'Altarello - Tasca Lanza']]);
  assert.equal(filtroEvidenza('quart', { Circoscrizione: 'IV' }), null);
  assert.equal(filtroEvidenza('boh', { Circoscrizione: 'IV' }), null);
});

test('filtroEvidenzaChiave: dalla chiave di zona al filtro MapLibre, null se incompleta', () => {
  assert.deepEqual(filtroEvidenzaChiave('circ', 'IV'), ['==', ['get', 'Circoscrizione'], 'IV']);
  assert.deepEqual(filtroEvidenzaChiave('quart', 'IV|Altarello'),
    ['all', ['==', ['get', 'Circoscrizione'], 'IV'], ['==', ['get', 'Quartiere'], 'Altarello']]);
  assert.deepEqual(filtroEvidenzaChiave('upl', 'IV|Altarello|Altarello - Tasca Lanza'),
    ['all', ['==', ['get', 'Circoscrizione'], 'IV'], ['==', ['get', 'Quartiere'], 'Altarello'], ['==', ['get', 'UPL'], 'Altarello - Tasca Lanza']]);
  assert.equal(filtroEvidenzaChiave('quart', 'IV'), null);
  assert.equal(filtroEvidenzaChiave('circ', ''), null);
  assert.equal(filtroEvidenzaChiave('boh', 'IV'), null);
});

test('i dati si scaricano una volta sola, anche accendendo di nuovo', async () => {
  const e = ambiente();
  await e.analisi.accendi();
  e.analisi.spegni();
  await e.analisi.accendi();
  assert.equal(e.caricamenti, 1);
});
