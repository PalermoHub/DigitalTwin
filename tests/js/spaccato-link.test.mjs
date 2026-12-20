import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parametriArea, leggiArea, daApplicare } from '../../js/spaccato/link.js';

test('area nel link: raggio del cerchio o UPL composte, andata e ritorno', () => {
  assert.deepEqual(leggiArea(`?${parametriArea({ zone: false, raggio: 250, upl: [] })}`), { presente: true, raggio: 250, upl: [] });
  assert.deepEqual(leggiArea(`?${parametriArea({ zone: true, raggio: 250, upl: ['Politeama', 'Libertà'] })}`), { presente: true, raggio: null, upl: ['Politeama', 'Libertà'] });
  // zona scelta dai soli Filtri: nessuna UPL, ma resta un link dello Spaccato
  assert.deepEqual(leggiArea(`?${parametriArea({ zone: true, raggio: 0, upl: [] })}`), { presente: true, raggio: null, upl: [] });
});

test('parametri non fidati: raggio nei limiti, e un link della mappa non è un link dello Spaccato', () => {
  assert.equal(leggiArea('?r=99999').raggio, 1000);
  assert.equal(leggiArea('?r=x').raggio, null);
  assert.equal(leggiArea('?v=v1j.abc').presente, false);
});

test('arrivando dalla mappa vince il passaggio, non il link rimasto nell’indirizzo', () => {
  assert.deepEqual(daApplicare({ stato: { a: ['catasto'] } }, { a: ['prg'] }), { a: ['catasto'] });
  assert.deepEqual(daApplicare(null, { a: ['prg'] }), { a: ['prg'] });
});

test('la pagina offre Condividi e riapre il link senza aprire la pila', () => {
  const pagina = readFileSync(new URL('../../js/spaccato-pagina.js', import.meta.url), 'utf8');
  assert.match(pagina, /collegaMenuCondivisione\(\$\('btn-condividi'\)/);
  assert.match(pagina, /let inArrivo = !!passaggio \|\| area\.presente/);
});
