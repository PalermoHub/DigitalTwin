import test from 'node:test';
import assert from 'node:assert/strict';
import { STRATI_ANALISI, schedeAttive } from '../../js/core/analisi-territorio-schede.js';

const zona = {
  popolazione: { res21: 100, str21: 10, res23: 110, str23: 11, p11: 90 },
  scuole: { n: 3, tipi: { 'Asilo nido': 1, 'Plesso scolastico': 2 } },
  edifici: { n: 10, area_mq: 1500.5, volume_mc: 9000, usi: { RES: 4, RES2: 2, COM1: 1, UNK: 2, 'n.d.': 1 } },
  fontanelle: { n: 5 },
};

test('popolazione: residenti 2023, variazione e barre 2011-2021-2023', () => {
  const m = STRATI_ANALISI.popolazione.modello(zona.popolazione);
  assert.equal(m.righe[0].valore, 110);
  assert.equal(m.righe[1].valore, 11);
  assert.equal(m.righe[2].valore, 10); // +10% sul 2021
  assert.deepEqual(m.grafico.voci.map(v => v.valore), [90, 100, 110]);
});

test('popolazione: senza residenti 2021 la variazione manca ma non solleva', () => {
  const m = STRATI_ANALISI.popolazione.modello({ ...zona.popolazione, res21: 0 });
  assert.equal(m.righe.length, 2);
});

test('scuole: totale e barre per tipo, dal più numeroso', () => {
  const m = STRATI_ANALISI.scuole.modello(zona.scuole);
  assert.equal(m.righe[0].valore, 3);
  assert.deepEqual(m.grafico.voci.map(v => v.valore), [2, 1]);
});

test('scuole: zona senza scuole, scheda con 0 e nessun grafico', () => {
  const m = STRATI_ANALISI.scuole.modello({ n: 0, tipi: {} });
  assert.equal(m.righe[0].valore, 0);
  assert.equal(m.grafico, null);
});

test('edifici: gli usi si raggruppano per famiglia e UNK e n.d. stanno insieme', () => {
  const m = STRATI_ANALISI.edifici.modello(zona.edifici);
  assert.deepEqual(m.righe.map(r => r.valore), [10, 1501, 9000]);
  const per = Object.fromEntries(m.grafico.voci.map(v => [v.chiave, v.valore]));
  assert.deepEqual(per, { RES: 6, COM: 1, UNK: 3 });
  assert.equal(m.grafico.tipo, 'ciambella');
});

test('strati puntuali: solo il conteggio', () => {
  const m = STRATI_ANALISI.fontanelle.modello(zona.fontanelle);
  assert.equal(m.righe[0].valore, 5);
  assert.equal(m.grafico, null);
});

test('schedeAttive: solo gli strati accesi e presenti nella zona, nell\'ordine del registro', () => {
  const r = schedeAttive(zona, new Set(['fontanelle', 'scuole', 'colonnine']));
  assert.deepEqual(r.map(s => s.id), ['scuole', 'fontanelle']); // colonnine accesa ma assente dai dati: nessun errore
});

test('schedeAttive: il trend della popolazione accende la scheda dei residenti', () => {
  assert.deepEqual(schedeAttive(zona, new Set(['trend-popolazione'])).map(s => s.id), ['popolazione']);
});

test('schedeAttive: zona vuota o senza strati accesi', () => {
  assert.deepEqual(schedeAttive({}, new Set(['scuole'])), []);
  assert.deepEqual(schedeAttive(zona, new Set()), []);
});

test('schedeAttive: gli id reali degli strati accendono le schede (popolazione per sezione, edificato, edifici 3D)', () => {
  assert.deepEqual(schedeAttive(zona, new Set(['coropletico'])).map(s => s.id), ['popolazione']);
  assert.deepEqual(schedeAttive(zona, new Set(['edificato'])).map(s => s.id), ['edifici']);
  assert.deepEqual(schedeAttive(zona, new Set(['edifici3d'])).map(s => s.id), ['edifici']);
});
