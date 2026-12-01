import test from 'node:test';
import assert from 'node:assert/strict';

import { comprimi, disponi, nastro } from '../../js/flussi/sankey.js';

test('comprimi cresce e comprime: il doppio non raddoppia lo spessore', () => {
  assert.equal(comprimi(0), 3);
  assert.equal(comprimi(1), 7);
  assert.ok(comprimi(10) < 2 * comprimi(5));
  assert.ok(comprimi(10) > comprimi(5));
  assert.equal(comprimi(-4), 3);
});

test('disponi mette le colonne da sinistra a destra e i nodi senza sovrapporsi', () => {
  const archi = [
    { da: 'f:a', a: 'e', peso: 3 },
    { da: 'f:b', a: 'e', peso: 1 },
    { da: 'e', a: 't:x', peso: 2 },
    { da: 'e', a: 't:y', peso: 2 },
  ];
  const colonne = [['f:a', 'f:b'], ['e'], ['t:x', 't:y']];
  const { pos, attacco, peso, larghezza, altezza } = disponi(colonne, archi, {
    passo: 200, spazio: 10, largo: 10, margine: 100, altezzaMin: 300,
  });

  assert.ok(pos.get('f:a').x < pos.get('e').x);
  assert.ok(pos.get('e').x < pos.get('t:x').x);
  assert.equal(pos.get('f:a').x, pos.get('f:b').x);
  assert.equal(pos.get('t:x').x, pos.get('t:y').x);
  assert.ok(pos.get('f:a').y + pos.get('f:a').h <= pos.get('f:b').y);
  assert.ok(pos.get('t:x').y + pos.get('t:x').h <= pos.get('t:y').y);

  assert.equal(peso.get(archi[0]), comprimi(3));
  for (const e of archi) {
    assert.ok(attacco.get(e).parte != null, 'manca l\'uscita');
    assert.ok(attacco.get(e).arriva != null, 'manca l\'ingresso');
  }
  assert.ok(larghezza > 0);
  assert.ok(altezza >= 300);
  assert.ok([...pos.values()].every((p) => p.y >= 10 && p.y + p.h <= altezza));
});

test('disponi regge le colonne vuote e non inventa nodi', () => {
  const { pos, altezza } = disponi([[], ['e'], []], [], { altezzaMin: 200 });
  assert.deepEqual([...pos.keys()], ['e']);
  assert.equal(altezza, 200);
});

test('nastro parte e arriva nei punti richiesti', () => {
  const d = nastro(10, 20, 110, 80);
  assert.ok(d.startsWith('M10,20'));
  assert.ok(d.endsWith('110,80'));
  assert.match(d, /C60,20 60,80 110,80/);
});
