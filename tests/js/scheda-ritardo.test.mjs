// tests/js/scheda-ritardo.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { unisci, sezioniConRitardo, creaGuardiaClic } from '../../js/core/scheda-modello.js';

const dati = { sezioni: [{ chiave: 'edificio', peso: 30 }, { chiave: 'rndt:attesa', peso: 100 }], legale: false };

const indirizzo = { chiave: 'indirizzo', peso: 10, titolo: 'Indirizzo', gruppi: [{ righe: [{ etichetta: 'Via', valore: 'VIA ROMA' }] }] };
const attesa = { chiave: 'rndt:attesa', peso: 100, titolo: 'Altri dati (RNDT)', sempre: true, gruppi: [{ righe: [{ etichetta: 'Stato', valore: 'in corso' }] }] };
const risultato = { chiave: 'rndt:rndt-1:0', peso: 100, titolo: 'PAI', legale: true, gruppi: [{ righe: [{ etichetta: 'Classe', valore: 'P3' }] }] };

test('le sezioni RNDT in ritardo sostituiscono il segnaposto e le altre restano', () => {
  const dati = unisci([indirizzo, attesa]);
  const nuovi = unisci([risultato]);
  const fuso = sezioniConRitardo(dati, nuovi);
  assert.deepEqual(fuso.sezioni.map(s => s.chiave), ['indirizzo', 'rndt:rndt-1:0']);
});

test('ordina per peso e porta il flag legale', () => {
  const dati = unisci([{ ...indirizzo, peso: 200 }, attesa]);
  const fuso = sezioniConRitardo(dati, unisci([risultato]));
  assert.deepEqual(fuso.sezioni.map(s => s.peso), [100, 200]);
  assert.equal(fuso.legale, true);
  assert.equal(sezioniConRitardo(unisci([indirizzo]), unisci([])).legale, false);
});

test('senza nuove sezioni toglie solo il segnaposto', () => {
  const fuso = sezioniConRitardo(unisci([indirizzo, attesa]), unisci([]));
  assert.deepEqual(fuso.sezioni.map(s => s.chiave), ['indirizzo']);
});

test('prefisso null non cancella RNDT', () => {
  const out = sezioniConRitardo(dati, { sezioni: [{ chiave: 'collegamenti', peso: 31 }] }, null);
  assert.deepEqual(out.sezioni.map(s => s.chiave), ['edificio', 'collegamenti', 'rndt:attesa']);
});

test('l\'arrivo di RNDT non cancella i collegamenti', () => {
  const con = sezioniConRitardo(dati, { sezioni: [{ chiave: 'collegamenti', peso: 31 }] }, null);
  const out = sezioniConRitardo(con, { sezioni: [{ chiave: 'rndt:x', peso: 100 }] });
  assert.deepEqual(out.sezioni.map(s => s.chiave), ['edificio', 'collegamenti', 'rndt:x']);
});

test('la guardia scade al clic successivo, anche sullo stesso punto', () => {
  const guardia = creaGuardiaClic();
  const primo = guardia.nuovo();
  assert.equal(primo(), true);
  const secondo = guardia.nuovo();
  assert.deepEqual([primo(), secondo()], [false, true]);
});

test('stessa chiave: sostituisce, non duplica', () => {
  const una = sezioniConRitardo(dati, { sezioni: [{ chiave: 'collegamenti', peso: 31 }] }, null);
  const due = sezioniConRitardo(una, { sezioni: [{ chiave: 'collegamenti', peso: 31 }] }, null);
  assert.equal(due.sezioni.filter(s => s.chiave === 'collegamenti').length, 1);
});
