import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leggi = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const css = leggi('css/app.css');

test('la «✕» del chip di zona non si schiaccia', () => {
  assert.match(css, /\.chip-zona \.chip-togli \{[^}]*flex: none/);
});

test('a pila aperta nello Spaccato il catalogo RNDT resta nella barra strumenti', () => {
  assert.match(css, /body:not\(\.sp-aperta:not\(\.sp-layer\)\):has\([^)]*data-pannello="rndt"\]\) #barra-strumenti > #btn-rndt/);
});

test('guida e testi non danno per accesa la selezione del territorio', () => {
  for (const p of ['guida/65-tab-opzioni.md', 'guida/en/65-tab-opzioni.md', 'js/core/guida-contenuti.js', 'js/locales/it.json', 'js/locales/en.json', 'guida/indice.json', 'guida/indice.en.json']) assert.doesNotMatch(leggi(p), /4\/5/, p);
  assert.doesNotMatch(leggi('guida/44-ricerca-e-filtri.md'), /è acceso all'inizio/);
  assert.doesNotMatch(leggi('guida/en/44-ricerca-e-filtri.md'), /on at first, and the choice/);
});

test('i testi non mandano a cercare il catalogo nella barra strumenti del computer', () => {
  assert.doesNotMatch(leggi('js/locales/it.json'), /catalogo nella barra strumenti|due layer, nella barra degli strumenti|fumetto, nella barra degli strumenti/);
  assert.doesNotMatch(leggi('js/locales/en.json'), /catalogue button in the toolbar|two layers, in the toolbar|button in the toolbar at the top right, or/);
});
