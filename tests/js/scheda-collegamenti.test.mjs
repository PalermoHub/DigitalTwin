import test from 'node:test';
import assert from 'node:assert/strict';
import { MASSIMO, urlBlocco, voceCollegamenti, caricaCollegamenti } from '../../js/layers/scheda-collegamenti.js';
import { tabScheda } from '../../js/core/scheda-modello.js';

const righe = v => v.gruppi.flatMap(g => g.righe);
const riga = (v, e) => righe(v).find(r => r.etichetta === e)?.valore;

test('urlBlocco', () => assert.equal(urlBlocco(129, 128), 'grafo/edifici/1.json'));

test('senza record o senza legami non c\'è voce', () => {
  assert.equal(voceCollegamenti(undefined), null);
  assert.equal(voceCollegamenti({}), null);
});

test('particelle, civici e zone', () => {
  const v = voceCollegamenti({ pa: [['12', '34', 0.99, 0.4], ['12', '35', 0.5, 0.1]], cv: [['VIA A', '1', 'B', 0]], zto: [['A2', 1]] });
  assert.equal(riga(v, 'Particelle catastali'), 'F. 12 part. 34 · F. 12 part. 35');
  assert.equal(riga(v, 'Numeri civici'), 'VIA A 1/B');
  assert.equal(riga(v, 'Zone PRG'), 'A2');
  assert.equal(tabScheda(v.peso, v.chiave), 'luogo');
});

test('civico fuori dall\'impronta è segnalato come vicino', () => {
  assert.equal(riga(voceCollegamenti({ cv: [['VIA A', '3', '', 6.4]] }), 'Numeri civici'), 'VIA A 3 (a 6 m)');
});

test('oltre il massimo dice quanti restano', () => {
  const pa = Array.from({ length: MASSIMO + 3 }, (_, i) => ['1', String(i), 1, 1]);
  const valore = riga(voceCollegamenti({ pa }), 'Particelle catastali');
  assert.equal(valore.split(' · ').length, MASSIMO + 1);
  assert.ok(valore.endsWith('+3'));
});

test('la nota dichiara che i collegamenti sono calcolati', () => {
  assert.match(voceCollegamenti({ zto: [['A', 1]] }).nota, /calcolati/);
});

const leggi = rel => Promise.resolve(rel === 'grafo/meta.json' ? { blocchi: 128 } : { '129': { zto: [['A', 1]] } });

test('legge meta e blocco', async () => assert.equal((await caricaCollegamenti(129, leggi))[0].chiave, 'collegamenti'));
test('edificio assente dal blocco', async () => assert.deepEqual(await caricaCollegamenti(1, leggi), []));
test('errore di rete: lista vuota', async () => assert.deepEqual(await caricaCollegamenti(129, () => Promise.reject(new Error('rete'))), []));
