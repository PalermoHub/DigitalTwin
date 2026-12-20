import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leggi = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

test('i pannelli di destra si collegano in un modulo comune, non più in app.js', () => {
  const app = leggi('js/app.js');
  assert.match(app, /creaPannelliExtra\(map,/);
  assert.doesNotMatch(app, /creaChatBot\(|collegaGeoimage\(|creaPannelloInterfaccia\(/);
  assert.match(leggi('js/core/pannelli-destra.js'), /export function creaPannelliExtra[\s\S]*export function pulsantiPannelliTelefono/);
});

test('menu a tendine e interruttore del tema stanno in menu-sito.js', () => {
  for (const f of ['js/app.js', 'js/core/testata-pagina.js']) {
    assert.match(leggi(f), /collegaTendine\(menu\)/);
    assert.doesNotMatch(leggi(f), /duplicaPrincipale/);
  }
  assert.match(leggi('js/app.js'), /collegaInterruttoreTema\(/);
});

test('la barra degli strumenti funziona anche senza i tasti che una pagina non ha', () => {
  const s = leggi('js/core/strumenti.js');
  assert.match(s, /if \(btn3d\)/);
  assert.match(s, /getElementById\('btn-home'\)\?\./);
  assert.match(s, /getElementById\('btn-fs'\)\?\./);
});
