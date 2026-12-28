import test from 'node:test';
import assert from 'node:assert/strict';
import { modelloCard, datiZona, inVista, conDivieto, senzaDoppioni, contaAree, asse, senzaConfini, ridotto, azioneNascondi } from '../../js/core/card-statistiche.js';

const zona = {
  popolazione: { res23: 1000, res21: 1008, str23: 40 },
  edifici: { n: 50 }, scuole: { n: 3 }, monumenti: { n: 0 }, colonnine: { n: 2 },
};

test('card nell\'ordine previsto, con lo zero mostrato', () => {
  const card = modelloCard(zona);
  assert.deepEqual(card.map(c => c.id), ['residenti', 'stranieri', 'edifici']); // gli strati non entrano nel riepilogo di partenza
  assert.equal(modelloCard({ edifici: { n: 0 } })[0].valore, 0);
});

test('variazione con un decimale e quota di stranieri sui residenti', () => {
  const [residenti, stranieri] = modelloCard(zona);
  assert.deepEqual(residenti.nota, { chiave: 'variazione', valore: -0.8 });
  assert.deepEqual(stranieri.nota, { chiave: 'quota', valore: 4 });
});

test('zona senza una voce: la card si salta', () => {
  assert.deepEqual(modelloCard({ edifici: { n: 1 } }).map(c => c.id), ['edifici']);
  assert.deepEqual(modelloCard(undefined), []);
});

test('datiZona sceglie città o zona per livello e chiave', () => {
  const dati = { zone: { citta: 'C', circ: { I: 'X' } } };
  assert.equal(datiZona(dati, { livello: '', chiave: '' }), 'C');
  assert.equal(datiZona(dati, { livello: 'circ', chiave: 'I' }), 'X');
});

const statistiche = { zone: { upl: { 'I|A|x': { popolazione: { res23: 100, res21: 110, str23: 10 } }, 'II|B|y': { popolazione: { res23: 40, res21: 40, str23: 4 } } } } };
const vista = {
  upl: ['I|A|x', 'II|B|y'],
  edifici: [[1, 1, 0, 3], [2, 2, 0, 1], [5, 5, 1, 2]],
  strati: { scuole: [[1, 1, 0], [5, 5, 1]], monumenti: [], colonnine: [] },
};
const nessuna = { livello: '', chiave: '' };

test('tutto sullo schermo: i totali, senza stime', () => {
  const v = inVista(vista, statistiche, nessuna, () => true);
  assert.equal(v.numeri.popolazione.res23, 140);
  assert.deepEqual(modelloCard(v.numeri).find(c => c.id === 'edifici'), { id: 'edifici', valore: 6, nota: { chiave: 'circoscrizioni', valore: 2 } });
  assert.deepEqual(inVista(vista, statistiche, nessuna, x => x < 2).conta('edificato').nota, { chiave: 'circoscrizione', valore: 1 });
  assert.equal(v.stima, false);
  assert.equal(v.conta('scuole').valore, 2);
  assert.equal(v.conta('upl').valore, 2);
});

test('solo una parte sullo schermo: conta il visibile, residenti in proporzione agli edifici', () => {
  const v = inVista(vista, statistiche, nessuna, x => x < 2);
  assert.equal(v.numeri.popolazione.res23, 75);
  assert.equal(v.stima, true);
  assert.equal(v.conta('scuole').valore, 1);
  assert.equal(v.conta('circoscrizioni').valore, 1);
  assert.equal(v.conta('radar'), null);
});

test('la zona scelta si somma allo schermo', () => {
  const v = inVista(vista, statistiche, { livello: 'circ', chiave: 'II' }, () => true);
  assert.equal(v.conta('scuole').valore, 1);
  assert.equal(v.numeri.popolazione.res23, 40);
});

test('terre bruciate: solo le particelle con divieto ancora attivo', () => {
  const terre = { incendi: { 1: { anno: 2023, data: '2023-07-01' }, 2: { anno: 1990, data: '1990-07-01' } },
    particelle: { a: { incendi: [[1, 1, 50, 0]] }, b: { incendi: [[2, 1, 50, 0]] } } };
  assert.deepEqual([...conDivieto(terre, '2026-12-27')], ['a']);
});

test('il riepilogo resta con i confini accesi e non ripete lo strato che dà già il numero', () => {
  const card = modelloCard(zona);
  assert.equal(senzaDoppioni(card, ['circoscrizioni']).length, card.length);
  assert.deepEqual(senzaDoppioni(card, ['scuole', 'coropletico', 'edifici3d']).map(c => c.id), ['stranieri']);
});

const aree = { upl: ['I|A|x', 'II|B|y'], strati: {
  geo_rischio: { unita: 'ha', modo: 'somma', classi: ['R3', 'R4'], righe: [[1, 1, 0, 2.4, 0], [1, 1, 0, 5, 1], [9, 9, 0, 100, 0], [1, 1, 1, 7, 0]] },
  omi: { unita: 'omi', modo: 'distinti', classi: [], righe: [[1, 1, 0, 1, 0], [2, 1, 0, 1, 0], [1, 1, 0, 1, 1]] },
  calore: { unita: 'gradi', modo: 'media', classi: [], righe: [[1, 1, 0, 80, 0, 2], [1, 1, 0, 45, 0, 1]] },
} };
const circI = { livello: 'circ', chiave: 'I' };
const vicino = x => x < 5;

test('somma: ettari visibili nella zona, classi dalla più estesa', () => {
  assert.deepEqual(contaAree(aree, 'geo_rischio', circI, vicino), { valore: 7, unita: 'ha', classi: [['R4', 5], ['R3', 2]] });
});

test('distinti contati una volta sola; media pesata, senza dati nessun numero', () => {
  assert.equal(contaAree(aree, 'omi', circI, vicino).valore, 2);
  assert.equal(contaAree(aree, 'calore', circI, vicino).valore, 41.7);
  assert.equal(contaAree(aree, 'calore', circI, () => false), null);
  assert.equal(contaAree(aree, 'assente', circI, vicino), null);
});

test('il verso dell\'elenco sceglie l\'asse di scorrimento', () => {
  assert.equal(asse(true).pos, 'scrollLeft');
  assert.equal(asse(false).pos, 'scrollTop');
  assert.deepEqual([asse(true).inizio, asse(true).segno], ['right', -1]); // il nastro parte da destra
  assert.deepEqual([asse(false).inizio, asse(false).segno], ['top', 1]);
});

test('i confini accesi non fanno card', () => {
  const s = [{ id: 'circoscrizioni' }, { id: 'quartieri' }, { id: 'upl' }, { id: 'scuole' }];
  assert.deepEqual(senzaConfini(s).map(x => x.id), ['scuole']);
});

test('con la scheda aperta il pannello è ridotto, finché non lo si espande', () => {
  assert.equal(ridotto(true, false), true);
  assert.equal(ridotto(true, true), false);
  assert.equal(ridotto(false, false), false);
});

test('espanso con la scheda aperta, la freccia in su rimpicciolisce senza salvare', () => {
  assert.equal(azioneNascondi(true, true), 'riduci');
  assert.equal(azioneNascondi(false, false), 'chiudi');
});
