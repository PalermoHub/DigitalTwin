import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leggi = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const html = () => leggi('spaccato.html');
const pagina = () => leggi('js/spaccato-pagina.js');

test('testata e piede della mappa, con il tema personalizzato già applicato', () => {
  for (const id of ['app-header', 'app-footer', 'menu-info', 'switch-tema', 'piede-coord']) assert.match(html(), new RegExp(`id="${id}"`));
  assert.match(html(), /dt-tema-ui/);
  assert.match(pagina(), /creaMenuSito\(/);
  assert.doesNotMatch(leggi('css/spaccato.css'), /100dvh/); // il piede sta nella griglia di app.css
});

test('la voce «Mappa» del menu torna con layer e vista, come «Torna alla mappa»', () => {
  assert.match(pagina(), /\[\.\.\.document\.querySelectorAll\('\.sp-torna'\), menu\.querySelector\('\[data-scheda="mappa"\]'\)\]/);
  assert.match(pagina(), /a\.href = conLink\('mappa\.html', location\.search\)/);
});

test('il pannello di destra ha anche Geoimage, Tema e Talia', () => {
  for (const id of ['geoimage-pannello', 'tema-ui-pannello', 'chatbot-pannello']) assert.match(html(), new RegExp(`id="${id}"`));
  assert.match(pagina(), /creaPannelliExtra\(map,/);
  assert.match(pagina(), /\.\.\.extra\.voci/);
  assert.match(pagina(), /talia:racconta/);
  assert.doesNotMatch(leggi('css/spaccato.css'), /scheda-talia,/);
  assert.match(leggi('js/spaccato/barra.js'), /filtraParole: creaFiltraParole\(filtroIncidenti\)/);
  assert.match(leggi('js/app.js'), /filtraDaTalia = creaFiltraParole\(filtroIncidenti\)/);
});
