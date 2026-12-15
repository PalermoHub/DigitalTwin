import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lisciaQuote, profiloQuote, quotaAllaDistanza, PROFONDITA_GALLERIA_M, RAMPA_GALLERIA_M } from '../../js/layers/trasporto-quote.js';

const cum6 = [0, 100, 200, 300, 400, 500];
const finiti = a => a.every(Number.isFinite);

test('ponte su terreno piatto: resta piatto', () => {
  const q = profiloQuote([10, 10, 10, 10, 10, 10], cum6, [{ da: 100, a: 400, tipo: 'ponte' }]);
  for (const v of q) assert.ok(Math.abs(v - 10) < 1e-9);
});

test('galleria su terreno piatto: agli imbocchi a livello strada, dentro sotto la superficie', () => {
  const cum = Array.from({ length: 26 }, (_, i) => i * 20); // vertici ogni 20 m, 0…500
  const q = profiloQuote(cum.map(() => 10), cum, [{ da: 100, a: 400, tipo: 'galleria' }]);
  assert.ok(Math.abs(q[5] - 10) < 1e-9 && Math.abs(q[20] - 10) < 1e-9, `imbocchi ${q[5]} ${q[20]}`);
  assert.ok(Math.abs(q[13] - (10 - PROFONDITA_GALLERIA_M)) < 1e-9, `centro ${q[13]}`);
  assert.ok(q[6] < 10 && q[6] > q[13], `scende in modo graduale: ${q[6]}`); // a 20 m dall'imbocco: metà rampa
  assert.ok(Math.abs(q[6] - (10 - PROFONDITA_GALLERIA_M * 20 / RAMPA_GALLERIA_M)) < 1e-9);
});

test('galleria sotto una collina: il mezzo non sale sopra gli imbocchi', () => {
  const terreno = [0, 0, 50, 50, 0, 0];
  const q = profiloQuote(terreno, cum6, [{ da: 100, a: 400, tipo: 'galleria' }]);
  const lim = Math.max(q[1], q[4]) + 1e-9;
  assert.ok(q[2] <= lim && q[3] <= lim, `quote ${q}`);
});

test('gallerie ai due estremi del tracciato: numeri finiti', () => {
  const q = profiloQuote([5, 6, 7, 8, 9, 10], cum6, [{ da: 0, a: 200, tipo: 'galleria' }, { da: 400, a: 500, tipo: 'ponte' }]);
  assert.equal(q.length, 6);
  assert.ok(finiti(q));
});

test('gallerie sovrapposte: finite e monotone se il terreno lo è', () => {
  const q = profiloQuote([0, 10, 20, 30, 40, 50], cum6, [{ da: 100, a: 300, tipo: 'galleria' }, { da: 200, a: 400, tipo: 'galleria' }]);
  assert.ok(finiti(q));
  for (let i = 1; i < q.length; i++) assert.ok(q[i] >= q[i - 1] - 1e-9, `quote ${q}`);
});

test('tratto con da >= a ignorato', () => {
  const t = [0, 10, 20, 30, 40, 50];
  const a = profiloQuote(t, cum6, []);
  const b = profiloQuote(t, cum6, [{ da: 300, a: 300, tipo: 'galleria' }, { da: 400, a: 100, tipo: 'ponte' }]);
  assert.deepEqual(b, a);
});

test('quotaAllaDistanza interpola e limita agli estremi', () => {
  const quote = [0, 10, 20, 30, 40, 50];
  assert.equal(quotaAllaDistanza(cum6, quote, 250), 25);
  assert.equal(quotaAllaDistanza(cum6, quote, -5), 0);
  assert.equal(quotaAllaDistanza(cum6, quote, 9999), 50);
});

test('lisciaQuote conserva la lunghezza e una rampa lineare', () => {
  const quote = [0, 10, 20, 30, 40, 50];
  const l = lisciaQuote(quote, cum6, 100);
  assert.equal(l.length, 6);
  for (let i = 1; i < 5; i++) assert.ok(Math.abs(l[i] - quote[i]) < 1e-9, `${l}`);
});

test('la mediana toglie buchi e picchi del DTM ma segue una salita regolare', async () => {
  const { mediana, profiloQuote } = await import('../../js/layers/trasporto-quote.js');
  const cum = Array.from({ length: 11 }, (_, i) => i * 20);
  const piana = [30, 30, 30, 0, 30, 30, 217, 30, 30, 30, 30];
  assert.deepEqual(mediana(piana, cum, 60).map(Math.round), Array(11).fill(30));
  const salita = cum.map(d => d / 10);
  mediana(salita, cum, 60).forEach((v, i) => assert.ok(Math.abs(v - salita[i]) <= 3.1)); // ai capi la finestra è asimmetrica
  assert.ok(Math.max(...profiloQuote(piana, cum, [])) < 40);
});
