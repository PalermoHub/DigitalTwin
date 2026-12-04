import test from 'node:test';
import assert from 'node:assert/strict';
import { nodiSchede } from '../../js/core/scheda-grafo-nodi.js';

const opz = {
  tabDi: (peso, chiave) => (chiave === 'particella' ? 'strumenti' : peso >= 6 ? 'servizi' : 'luogo'),
  coloreTab: { servizi: '#111', luogo: '#222', strumenti: '#333' },
  coloreCatasto: '#0a0',
  titoloCatasto: 'Catasto',
};

test('ogni scheda con titolo diventa un nodo figlio del suo tab', () => {
  const { nodi, archi } = nodiSchede([
    { chiave: 'fermata-1', peso: 6, titolo: 'Fermata Roma' },
    { chiave: 'colonnine:gruppo', peso: 6, titolo: 'Colonnine di ricarica' },
    { chiave: 'omi', peso: 3, titolo: 'OMI' },
  ], opz);
  assert.deepEqual(nodi.map(n => n.id), ['sez:servizi:fermata-1', 'sez:servizi:colonnine:gruppo', 'sez:luogo:omi']);
  assert.deepEqual(archi.map(a => a.da), ['tab:servizi', 'tab:servizi', 'tab:luogo']);
  assert.equal(nodi[0].colore, '#111');
});

test('il catasto ha titolo e colore suoi; senza titolo o doppioni non c\'è nodo', () => {
  const { nodi } = nodiSchede([
    { chiave: 'particella', peso: 4 },
    { chiave: 'x', peso: 6 },
    { chiave: 'y', peso: 6, titolo: 'Y' },
    { chiave: 'y', peso: 6, titolo: 'Y' },
  ], opz);
  assert.deepEqual(nodi.map(n => n.etichetta), ['Catasto', 'Y']);
  assert.equal(nodi[0].colore, '#0a0');
});

test('riepiloghi esclusi e, oltre il massimo per tab, un solo nodo «altre N»', () => {
  const sezioni = [
    { chiave: 'pnrr-tendina', peso: 6, titolo: 'Tendina' },
    ...Array.from({ length: 9 }, (_, i) => ({ chiave: `p${i}`, peso: 6, titolo: `P${i}` })),
    { chiave: 'pnrr-sintesi', peso: 6, titolo: 'Sintesi' },
    { chiave: 'omi', peso: 3, titolo: 'OMI' },
  ];
  const { nodi, archi } = nodiSchede(sezioni, { ...opz, massimo: 6, altre: n => `altre ${n}` });
  assert.equal(nodi.filter(n => n.categoria === 'servizi').length, 7);
  assert.deepEqual(nodi.find(n => n.id === 'sez:servizi:altre').etichetta, 'altre 3');
  assert.ok(nodi.some(n => n.id === 'sez:luogo:omi'));
  assert.equal(archi.length, nodi.length);
});

test('con un ramo aperto compaiono solo le schede di quel tab', () => {
  const sezioni = [
    { chiave: 'a', peso: 6, titolo: 'A' },
    { chiave: 'omi', peso: 3, titolo: 'OMI' },
  ];
  assert.deepEqual(nodiSchede(sezioni, { ...opz, aperto: null }).nodi, []);
  assert.deepEqual(nodiSchede(sezioni, { ...opz, aperto: 'servizi' }).nodi.map(n => n.id), ['sez:servizi:a']);
});
