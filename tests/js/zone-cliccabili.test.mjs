import test from 'node:test';
import assert from 'node:assert/strict';
import { caricaZone, zoneAttive } from '../../js/core/zone-cliccabili.js';

const archivio = v => ({ getItem: () => v });

test('la selezione automatica del territorio è spenta se non la si è accesa', () => {
  assert.equal(caricaZone(archivio(null)), false);
  assert.equal(zoneAttive(), false);
  assert.equal(caricaZone(archivio('1')), true);
  assert.equal(caricaZone(archivio('0')), false);
  assert.equal(caricaZone(null), false);
});
