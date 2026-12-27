import test from 'node:test';
import assert from 'node:assert/strict';
import { vociPercorso } from '../../js/core/zone.js';

test('percorso: un passo per livello scelto, UPL omonima distinta', () => {
  const v = vociPercorso({ circ: 'VIII', quart: 'VIII|Montepellegrino', upl: 'VIII|Montepellegrino|Montepellegrino' });
  assert.deepEqual(v.map(x => x.etichetta), ['VIII · Libertà', 'Montepellegrino', 'UPL Montepellegrino']);
  assert.deepEqual(v.map(x => x.livello), ['circ', 'quart', 'upl']);
  assert.deepEqual(vociPercorso({ circ: '', quart: '', upl: '' }), []);
});
