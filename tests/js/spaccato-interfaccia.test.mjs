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

test('barra degli strumenti senza 3D e Strati 3D; a pila aperta Street View e Tabella si spengono', () => {
  for (const id of ['btn-home', 'btn-tabella', 'btn-rndt', 'btn-posizione', 'btn-fs', 'btn-streetview', 'btn-chatbot', 'btn-tema']) assert.match(html(), new RegExp(`id="${id}"`));
  assert.doesNotMatch(html(), /id="btn-3d"|id="btn-strati3d"/);
  assert.match(pagina(), /collegaStrumenti\(map\)/);
  assert.doesNotMatch(pagina(), /collegaZoom\(/);
  assert.match(pagina(), /const mappaVisibile = \(\) => !document\.body\.classList\.contains\('sp-aperta'\) \|\| document\.body\.classList\.contains\('sp-mappa'\)/);
  assert.match(pagina(), /import\('\.\/core\/tabella\/index\.js'\)/);
});

test('telefono: menu raggiungibile, pannelli dal foglio «Strati», elenco e legenda ripiegati a pila aperta', () => {
  assert.match(leggi('css/spaccato.css'), /body\.spaccato #menu-info-toggle \{ display: flex; \}/);
  assert.match(pagina(), /pulsantiPannelliTelefono\(rail\)/);
  assert.match(pagina(), /btn-tabella-m/);
  assert.match(html(), /id="sp-ripiega"/);
  assert.match(leggi('css/spaccato.css'), /#sp-nav\.sp-ripiegato > :not\(#sp-ripiega, #sp-chiudi\) \{ display: none; \}/);
});

test('Esc non chiude la pila mentre si scrive o si chiude un popup o un pannello', () => {
  assert.match(pagina(), /const escAltrove = e => !!document\.querySelector\('#condividi-menu:not\(\[hidden\]\)'\)\s*\|\| !!e\.target\.closest\?\.\(/);
  assert.match(pagina(), /if \(e\.key !== 'Escape' \|\| pila\.hidden \|\| escAltrove\(e\)\) return;/);
});

test('a pila aperta è spento anche il tasto Tabella del telefono', () => {
  assert.match(pagina(), /for \(const b of \[btnTabella, btnSv, btnTabellaM\]\) b\.disabled = !visibile;/);
});

test('tablet in verticale: la barra degli strumenti va a capo invece di uscire dalla mappa', () => {
  assert.match(leggi('css/spaccato.css'), /@media \(min-width: 721px\) and \(max-width: 860px\) \{\s*body\.spaccato #barra-strumenti \{ flex-wrap: wrap;/);
});
