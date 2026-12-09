import { test } from 'node:test';
import assert from 'node:assert/strict';
import { messaggioErrore } from '../../js/layers/trasporto-fotorealistico.js';

test('messaggioErrore: chiave i18n per ogni causa', () => {
  assert.equal(messaggioErrore(null, false), 'foto.errToken');
  assert.equal(messaggioErrore(401, true), 'foto.errRifiutato');
  assert.equal(messaggioErrore(403, true), 'foto.errRifiutato');
  assert.equal(messaggioErrore(429, true), 'foto.errQuota');
  assert.equal(messaggioErrore(500, true), 'foto.errRete');
  assert.equal(messaggioErrore(null, true), 'foto.errRete');
});
