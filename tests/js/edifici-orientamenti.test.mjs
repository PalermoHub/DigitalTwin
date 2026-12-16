import test from 'node:test';
import assert from 'node:assert/strict';
import { contaOrientamenti, vociColori, famiglie, SETTORI, COLORI, COLORI_ALTRI, coloriEdifici } from '../../js/layers/edifici-orientamenti.js';

const conteggi = picchi => {
  const settori = new Array(SETTORI).fill(0);
  for (const [i, n] of Object.entries(picchi)) settori[i] = n;
  return settori;
};

test('la legenda elenca le due famiglie, gli altri assi per punti cardinali', () => {
  const settori = conteggi({ 2: 50, 20: 30, 11: 5, 31: 4 });
  const voci = vociColori({ settori, validi: 89 }, famiglie(settori));
  assert.deepEqual(voci.map(v => [v.colore, v.n]), [[COLORI[0], 50], [COLORI[1], 30], [COLORI_ALTRI[3], 5], [COLORI_ALTRI[7], 4]]);
  assert.deepEqual(voci.slice(2).map(v => v.testo), ['Asse ENE–OSO', 'Asse SSE–NNO']);
});

test('le voci senza edifici non compaiono', () => {
  const settori = conteggi({ 2: 10 });
  const voci = vociColori({ settori, validi: 10 }, famiglie(settori));
  assert.deepEqual(voci.map(v => v.colore), [COLORI[0]]);
});

test('il colore neutro degli edifici non calcolati è l\'ultima voce, senza conteggio', () => {
  const settori = conteggi({ 2: 10 });
  const ultima = vociColori({ settori, validi: 10 }, famiglie(settori), '#8a94a8').at(-1);
  assert.deepEqual([ultima.colore, ultima.n], ['#8a94a8', null]);
});

test('un edificio a più parti tiene l\'asse della prima anche se una parte successiva è diversa', () => {
  const lungo = [[0, 0], [0.003, 0], [0.003, 0.001], [0, 0.001], [0, 0]];
  const quadrato = [[1, 0], [1.001, 0], [1.001, 0.001], [1, 0.001], [1, 0]];
  const { assi } = contaOrientamenti([{ id: 7, geometry: { type: 'MultiPolygon', coordinates: [[lungo], [quadrato]] } }]);
  assert.equal(assi.get(7), 18); // lato lungo est-ovest: 90°
});

test('anche un edificio quasi quadrato ha un asse, un colore ed entra nella rosa', () => {
  const quadrato = [[0, 0], [0.00101, 0], [0.00101, 0.001], [0, 0.001], [0, 0]];
  const c = contaOrientamenti([{ id: 1, geometry: { type: 'Polygon', coordinates: [quadrato] } }]);
  assert.equal(c.validi, 1);
  assert.equal(coloriEdifici(c.assi, famiglie(c.settori)).get(1), COLORI[0]);
});

test('le famiglie in legenda riportano anche i punti cardinali', () => {
  const settori = conteggi({ 4: 5, 6: 50, 8: 5, 22: 3, 24: 30, 26: 3 }); // picchi a 30–35° e 120–125°
  const voci = vociColori({ settori, validi: 96 }, famiglie(settori));
  assert.equal(voci[0].testo, 'Asse 20–45° (NNE–SSO)');
  assert.equal(voci[1].testo, 'Asse 110–135° (ESE–ONO)');
});
