import test from 'node:test';
import assert from 'node:assert/strict';
import { OPERATORI, applicaCondizioni } from '../../js/core/tabella/condizioni.js';

const R = [
  { chiave: 'a', proprieta: { altezza: 25, particelle: '12/3; 12/9', zona: 'A2' } },
  { chiave: 'b', proprieta: { altezza: 8.5, particelle: '12/34', zona: 'a2' } },
  { chiave: 'c', proprieta: { altezza: null, particelle: '', zona: 'B1' } },
];
const chiavi = c => applicaCondizioni(R, c).map(r => r.chiave).join('');

test('gli operatori sono quelli previsti, in quest\'ordine', () => {
  assert.deepEqual(OPERATORI, ['uguale', 'diverso', 'contiene', 'voce', 'maggiore', 'minore', 'vuoto', 'nonVuoto']);
});
test('numeri, anche con la virgola', () => {
  assert.equal(chiavi([{ campo: 'altezza', op: 'maggiore', valore: '20' }]), 'a');
  assert.equal(chiavi([{ campo: 'altezza', op: 'minore', valore: '8,6' }]), 'b');
});
test('il vuoto non è zero', () => assert.equal(chiavi([{ campo: 'altezza', op: 'minore', valore: '100' }]), 'ab'));
test('vuoto e non vuoto', () => {
  assert.equal(chiavi([{ campo: 'altezza', op: 'vuoto' }]), 'c');
  assert.equal(chiavi([{ campo: 'particelle', op: 'nonVuoto' }]), 'ab');
});
test('voce intera dentro un elenco', () => assert.equal(chiavi([{ campo: 'particelle', op: 'voce', valore: '12/3' }]), 'a'));
test('contiene è per frammento', () => assert.equal(chiavi([{ campo: 'particelle', op: 'contiene', valore: '12/3' }]), 'ab'));
test('maiuscole ignorate, diverso include i vuoti', () => {
  assert.equal(chiavi([{ campo: 'zona', op: 'uguale', valore: 'A2' }]), 'ab');
  assert.equal(chiavi([{ campo: 'altezza', op: 'diverso', valore: '25' }]), 'bc');
});
test('più condizioni insieme', () => assert.equal(chiavi([{ campo: 'zona', op: 'uguale', valore: 'a2' }, { campo: 'altezza', op: 'maggiore', valore: '20' }]), 'a'));
test('condizione incompleta ignorata', () => {
  assert.equal(chiavi([{ campo: 'altezza', op: 'maggiore', valore: '' }]), 'abc');
  assert.equal(chiavi([{ campo: 'altezza', op: 'maggiore', valore: 'abc' }]), 'abc');
});

test('uguale confronta i numeri anche con la virgola', () => {
  assert.equal(chiavi([{ campo: 'altezza', op: 'uguale', valore: '8,5' }]), 'b');
});
test('voce: gli spazi attorno alla voce non contano', () => {
  assert.equal(chiavi([{ campo: 'particelle', op: 'voce', valore: ' 12/9 ' }]), 'a');
});
test('campo assente: vuoto sì, numerico no', () => {
  assert.equal(chiavi([{ campo: 'manca', op: 'vuoto' }]), 'abc');
  assert.equal(chiavi([{ campo: 'manca', op: 'maggiore', valore: '0' }]), '');
});
test('senza condizioni restituisce le stesse righe', () => assert.strictEqual(applicaCondizioni(R, []), R));
