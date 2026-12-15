import test from 'node:test';
import assert from 'node:assert/strict';
import { livelloFigli, chiaviFigli, percorso, chiaveDaProprieta, livelloBersaglio, dentroZona } from '../../js/core/analisi-territorio-stato.js';

test('livelloFigli: dalla radice alle UPL, poi niente', () => {
  assert.equal(livelloFigli(''), 'circ');
  assert.equal(livelloFigli('circ'), 'quart');
  assert.equal(livelloFigli('quart'), 'upl');
  assert.equal(livelloFigli('upl'), null);
});

test('chiaviFigli: dalla radice tutte le 8 circoscrizioni', () => {
  assert.equal(chiaviFigli('', '').length, 8);
});

test('chiaviFigli: i quartieri di una circoscrizione e solo i suoi', () => {
  const q = chiaviFigli('circ', 'IV');
  assert.ok(q.includes('IV|Altarello'));
  assert.ok(q.every(k => k.startsWith('IV|')));
});

test('chiaviFigli: le UPL di un quartiere, anche quella che cade in un\'altra circoscrizione', () => {
  const u = chiaviFigli('quart', 'III|Oreto- Stazione');
  assert.ok(u.includes('III|Oreto- Stazione|Oreto Guadagna'));
  assert.ok(u.includes('II|Oreto- Stazione|Corso dei Mille - S.Erasmo'));
});

test('chiaviFigli: le UPL non hanno figli', () => {
  assert.deepEqual(chiaviFigli('upl', 'IV|Altarello|Altarello - Tasca Lanza'), []);
});

test('percorso: radice, circoscrizione, quartiere, UPL', () => {
  const p = percorso('upl', 'IV|Altarello|Altarello - Tasca Lanza');
  assert.deepEqual(p.map(v => v.livello), ['', 'circ', 'quart', 'upl']);
  assert.deepEqual(p.map(v => v.chiave), ['', 'IV', 'IV|Altarello', 'IV|Altarello|Altarello - Tasca Lanza']);
  assert.equal(p[0].etichetta, 'Palermo');
  assert.equal(p[3].etichetta, 'Altarello - Tasca Lanza');
});

test('percorso: dalla radice resta la sola radice', () => {
  assert.deepEqual(percorso('', '').map(v => v.livello), ['']);
});

test('chiaveDaProprieta: tronca ai livelli richiesti', () => {
  const props = { Circoscrizione: 'IV', Quartiere: 'Altarello', UPL: 'Altarello - Tasca Lanza' };
  assert.equal(chiaveDaProprieta('circ', props), 'IV');
  assert.equal(chiaveDaProprieta('quart', props), 'IV|Altarello');
  assert.equal(chiaveDaProprieta('upl', props), 'IV|Altarello|Altarello - Tasca Lanza');
  assert.equal(chiaveDaProprieta('quart', { Circoscrizione: 'IV' }), '');
});

test('livelloBersaglio: primo livello sotto la zona con il confine acceso', () => {
  const tutti = () => true;
  assert.equal(livelloBersaglio('', tutti), 'circ');
  assert.equal(livelloBersaglio('circ', tutti), 'quart');
  assert.equal(livelloBersaglio('circ', l => l === 'upl'), 'upl'); // salta il livello spento
  assert.equal(livelloBersaglio('upl', tutti), null);
  assert.equal(livelloBersaglio('', () => false), null);
});

test('dentroZona: circoscrizione per nome, quartiere/UPL per quartiere', () => {
  assert.ok(dentroZona('', '', {}));
  assert.ok(dentroZona('circ', 'IV', { Circoscrizione: 'IV' }));
  assert.ok(!dentroZona('circ', 'IV', { Circoscrizione: 'V' }));
  assert.ok(dentroZona('quart', 'IV|Altarello', { Quartiere: 'Altarello' }));
  assert.ok(!dentroZona('quart', 'IV|Altarello', { Quartiere: 'Noce' }));
});
