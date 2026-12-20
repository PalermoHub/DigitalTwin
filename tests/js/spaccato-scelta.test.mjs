import test from 'node:test';
import assert from 'node:assert/strict';
import { ordineDischi, distanzaContorno } from '../../js/spaccato/modello.js';

const dischi = [{ id: 'sotto', y: 0 }, { id: 'mezzo', y: 100 }, { id: 'confini', y: 200, confine: true }];

test('dall’alto si prova prima il disco più alto, i confini per ultimi', () => {
  assert.deepEqual(ordineDischi(dischi, 1000, -1).map(d => d.id), ['mezzo', 'sotto', 'confini']);
});

test('i dischi alle spalle del raggio non contano', () => {
  assert.deepEqual(ordineDischi(dischi, 150, -1).map(d => d.id), ['mezzo', 'sotto']);
});

test('distanza di un punto dal contorno sullo schermo', () => {
  const quadrato = [[0, 0], [100, 0], [100, 100], [0, 100]];
  assert.equal(distanzaContorno([50, -8], quadrato), 8);
  assert.equal(distanzaContorno([-6, 50], quadrato), 6); // anche il lato di chiusura
  assert.equal(distanzaContorno([50, 50], quadrato), 50);
});
