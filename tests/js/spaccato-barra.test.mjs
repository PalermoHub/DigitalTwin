import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stratiDinamici } from '../../js/spaccato/barra-strati.js';

const host = elenco => ({ elenco: () => elenco });

test('i layer RNDT e i «miei» diventano strati della pila, con gli id di mappa', () => {
  const rndt = host([{ id: 'rndt-1', nome: 'Frane', idMappa: ['rndt-1-fill'], visibile: true }]);
  const miei = host([{ id: 'miei-1', nome: 'Orti', idMappa: ['miei-1-punti', 'miei-1-linee'], visibile: true }]);
  assert.deepEqual(stratiDinamici([rndt, miei]), [
    { id: 'rndt-1', etichetta: 'Frane', layers: ['rndt-1-fill'] },
    { id: 'miei-1', etichetta: 'Orti', layers: ['miei-1-punti', 'miei-1-linee'] },
  ]);
});

test('un layer senza strati di mappa (non ancora caricato) non rompe la pila', () => {
  assert.deepEqual(stratiDinamici([host([{ id: 'rndt-2', nome: 'X' }])]), [{ id: 'rndt-2', etichetta: 'X', layers: [] }]);
});

test('spaccato.html ha i contenitori che servono alle voci della barra, e il cursore dello zoom', () => {
  const html = readFileSync(new URL('../../spaccato.html', import.meta.url), 'utf8');
  for (const id of ['rndt-pannello', 'pannello-filtri', 'f-circ', 'f-quart', 'f-upl', 'f-linea', 'sicurezza-anno', 'sicurezza-gravita',
    'analisi-switch', 'analisi-pannello', 'cerca-foglio', 'cerca-numero', 'cerca-particella-vai', 'cerca-particella-esito',
    'filtri-chips', 'filtri-linea-chips', 'filtri-incidenti-chips']) assert.match(html, new RegExp(`id="${id}"`), id);
  for (const id of ['zoom-box', 'zoom-slider', 'zoom-badge']) assert.match(html, new RegExp(`id="${id}"`), id);
});

test('le sorgenti dei layer aggiunti danno un id a ogni elemento: i pezzi dei tile si contano una volta', () => {
  const host = readFileSync(new URL('../../js/rndt/host.js', import.meta.url), 'utf8');
  assert.match(host, /addSource\(id, \{ type: 'geojson', data: dati, generateId: true \}\)/);
});

test('ripristina dei layer aggiunti si può attendere, anche se uno dei due fallisce', () => {
  const barra = readFileSync(new URL('../../js/spaccato/barra.js', import.meta.url), 'utf8');
  assert.match(barra, /ripristina: \(\) => Promise\.allSettled\(\[aggiungi\.ripristina\(\), rndt\.ripristina\(\)/);
});

test('lo Spaccato riceve lo stato della mappa, segna il ritorno e non ripristina due volte', () => {
  const pagina = readFileSync(new URL('../../js/spaccato-pagina.js', import.meta.url), 'utf8');
  for (const nome of ['leggiArrivo', 'segnaRitorno', 'scartaRitorno', 'applica']) assert.match(pagina, new RegExp(`\\b${nome}\\(`), nome);
  assert.equal(pagina.match(/barra\.ripristina\(\)/g).length, 1);
  assert.match(readFileSync(new URL('../../spaccato.html', import.meta.url), 'utf8'), /id="sp-torna"/);
});

test('arrivando dalla mappa la pila non si apre da sé: prima si sceglie zona o cerchio', () => {
  const pagina = readFileSync(new URL('../../js/spaccato-pagina.js', import.meta.url), 'utf8');
  const arrivo = pagina.slice(pagina.indexOf('Promise.race([pronta,'), pagina.indexOf("$('sp-modifica').addEventListener"));
  assert.ok(arrivo.includes('daApplicare(passaggio'));
  assert.doesNotMatch(arrivo, /costruisci\(/);
});
