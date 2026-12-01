import test from 'node:test';
import assert from 'node:assert/strict';
import { riepiloga } from '../../js/core/tabella/riepilogo.js';

const R = [
  { proprieta: { zona: 'A', altezza: 10, particelle: '1/1; 1/2' } },
  { proprieta: { zona: 'A', altezza: null, particelle: '1/1' } },
  { proprieta: { zona: '', altezza: 4, particelle: '' } },
];
const p = out => out.map(r => r.proprieta);

test('conteggio, con il gruppo dei vuoti', () => assert.deepEqual(p(riepiloga(R, { per: 'zona' })), [{ zona: 'A', righe: 2 }, { zona: '', righe: 1 }]));
test('la media ignora i vuoti e dice su quante righe', () => {
  assert.deepEqual(p(riepiloga(R, { per: 'zona', calcola: { campo: 'altezza', funzione: 'media' } }))[0], { zona: 'A', righe: 2, con_valore: 1, media_altezza: 10 });
});
test('gruppo senza valori: risultato vuoto, non zero', () => {
  const out = riepiloga([{ proprieta: { zona: 'C', altezza: null } }], { per: 'zona', calcola: { campo: 'altezza', funzione: 'somma' } });
  assert.deepEqual(p(out)[0], { zona: 'C', righe: 1, con_valore: 0, somma_altezza: null });
});
test('separa: una riga conta una volta in ogni voce', () => {
  assert.deepEqual(p(riepiloga(R, { per: 'particelle', separa: true })), [{ particelle: '1/1', righe: 2 }, { particelle: '', righe: 1 }, { particelle: '1/2', righe: 1 }]);
});
test('voce ripetuta nella stessa cella conta una volta', () => assert.equal(riepiloga([{ proprieta: { v: 'x; x' } }], { per: 'v', separa: true })[0].proprieta.righe, 1));

test('a parità di righe ordina i gruppi come numeri, il vuoto prima', () => {
  const righe = [{ proprieta: { z: 'B10' } }, { proprieta: { z: 'B2' } }, { proprieta: { z: 'B1' } }, { proprieta: { z: '' } }];
  assert.deepEqual(p(riepiloga(righe, { per: 'z' })).map(g => g.z), ['', 'B1', 'B2', 'B10']);
});
test('somma, minimo e massimo; la media ha due decimali', () => {
  const righe = [
    { proprieta: { g: 'X', n: 1 } },
    { proprieta: { g: 'X', n: 2 } },
    { proprieta: { g: 'X', n: 2 } },
    { proprieta: { g: 'X', n: 'n.d.' } },
  ];
  const calcola = funzione => p(riepiloga(righe, { per: 'g', calcola: { campo: 'n', funzione } }))[0];
  assert.deepEqual(calcola('media'), { g: 'X', righe: 4, con_valore: 3, media_n: 1.67 });
  assert.deepEqual(calcola('somma'), { g: 'X', righe: 4, con_valore: 3, somma_n: 5 });
  assert.equal(calcola('min').min_n, 1);
  assert.equal(calcola('max').max_n, 2);
});
test('i gruppi non hanno geometria e hanno una chiave propria', () => {
  const [g] = riepiloga(R, { per: 'zona' });
  assert.deepEqual(g.geometrie, []);
  assert.equal(g.chiave, 'zona:A');
});
