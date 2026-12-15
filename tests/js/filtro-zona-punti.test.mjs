import test from 'node:test';
import assert from 'node:assert/strict';
import { combina, idAmmessiDa, condizioneDa, condizioneProprieta, impostaDati, idAmmessi, condizione, suCambio, impostaZona } from '../../js/core/filtro-zona-punti.js';

const DATI = {
  versione: 1,
  upl: [
    'I|Q1|U1',
    'II|Q2|U2',
    'III|Oreto- Stazione|Oreto Guadagna',
    'II|Oreto- Stazione|Corso dei Mille - S.Erasmo',
  ],
  strati: {
    monumenti: { 0: ['a', 'a2'], 1: ['b'], 2: ['c'], 3: ['d'] },
    scuole: { 1: ['scuola-1'] },
  },
};

const zona = (livello, chiave) => ({ livello, chiave });

test('nessuna zona: nessun filtro (null)', () => {
  assert.equal(idAmmessiDa(DATI, 'monumenti', null), null);
  assert.equal(idAmmessiDa(DATI, 'monumenti', zona('', '')), null);
  assert.equal(condizioneDa(DATI, 'monumenti', zona('', '')), null);
});

test('circoscrizione: le UPL con quella circoscrizione nella chiave (anche Oreto in II)', () => {
  assert.deepEqual(idAmmessiDa(DATI, 'monumenti', zona('circ', 'I')), new Set(['a', 'a2']));
  assert.deepEqual(idAmmessiDa(DATI, 'monumenti', zona('circ', 'II')), new Set(['b', 'd']));
  assert.deepEqual(idAmmessiDa(DATI, 'scuole', zona('circ', 'II')), new Set(['scuola-1']));
});

test('quartiere: per nome, comprende la UPL che cade in un\'altra circoscrizione', () => {
  assert.deepEqual(idAmmessiDa(DATI, 'monumenti', zona('quart', 'III|Oreto- Stazione')), new Set(['c', 'd']));
  assert.deepEqual(idAmmessiDa(DATI, 'monumenti', zona('quart', 'II|Q2')), new Set(['b']));
});

test('UPL: solo quella scelta', () => {
  assert.deepEqual(idAmmessiDa(DATI, 'monumenti', zona('upl', 'II|Oreto- Stazione|Corso dei Mille - S.Erasmo')), new Set(['d']));
  assert.deepEqual(idAmmessiDa(DATI, 'monumenti', zona('upl', 'I|Q1|U1')), new Set(['a', 'a2']));
});

test('condizione: espressione MapLibre con gli id letterali', () => {
  assert.deepEqual(condizioneDa(DATI, 'monumenti', zona('circ', 'II')), ['in', ['get', 'id'], ['literal', ['b', 'd']]]);
  assert.equal(condizioneDa(DATI, 'monumenti', null), null);
});

test('condizione: campo diverso da id o espressione MapLibre già pronta', () => {
  assert.deepEqual(condizioneDa(DATI, 'monumenti', zona('circ', 'II'), 'cup'), ['in', ['get', 'cup'], ['literal', ['b', 'd']]]);
  assert.deepEqual(condizioneDa(DATI, 'monumenti', zona('circ', 'I'), ['to-string', ['get', 'id']]), ['in', ['to-string', ['get', 'id']], ['literal', ['a', 'a2']]]);
});

test('condizioneProprieta: circoscrizione, quartiere e UPL dalle proprietà dei tile', () => {
  assert.equal(condizioneProprieta(null), null);
  const campi = { circ: 'Circoscrizione', quart: 'Quartiere', upl: 'UPL' };
  assert.deepEqual(condizioneProprieta(zona('circ', 'I'), campi), ['==', ['get', 'Circoscrizione'], 'I']);
  assert.deepEqual(condizioneProprieta(zona('quart', 'III|Oreto- Stazione'), campi), ['==', ['get', 'Quartiere'], 'Oreto- Stazione']);
  assert.deepEqual(condizioneProprieta(zona('upl', 'II|Oreto- Stazione|Corso dei Mille - S.Erasmo'), campi), ['==', ['get', 'UPL'], 'Corso dei Mille - S.Erasmo']);
});

test('combina: il filtro di zona si somma (AND) a quello del layer', () => {
  const lt = ['in', ['get', 'tipo'], ['literal', ['Asilo nido']]];
  const id = ['in', ['get', 'id'], ['literal', ['a']]];
  assert.equal(combina(null, null), null);
  assert.deepEqual(combina(lt, null), lt);
  assert.deepEqual(combina(null, id), id);
  assert.deepEqual(combina(lt, id), ['all', lt, id]);
  assert.deepEqual(combina(['all', lt, id], id), ['all', lt, id, id]);
});

test('stato: idAmmessi e condizione usano i dati caricati', () => {
  impostaDati(DATI);
  assert.deepEqual(idAmmessi('monumenti', zona('circ', 'I')), new Set(['a', 'a2']));
  assert.deepEqual(condizione('scuole', zona('circ', 'II')), ['in', ['get', 'id'], ['literal', ['scuola-1']]]);
  impostaDati(null);
});

test('suCambio: avvisa al cambio di zona e al ritorno a nessuna zona', () => {
  const viste = [];
  const via = suCambio(z => viste.push(z));
  impostaZona({ livello: 'circ', chiave: 'II' });
  impostaZona({ livello: '', chiave: '' });
  via();
  assert.deepEqual(viste, [zona('circ', 'II'), zona('', '')]);
});
