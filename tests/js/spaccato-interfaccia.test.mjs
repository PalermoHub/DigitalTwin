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

test('«apri questo luogo» di Talia: chiude la pila, apre la scheda e non tocca cerchio e zone', () => {
  assert.match(leggi('js/core/scheda.js'), /map\.fire\('click', \{ point: map\.project\(lngLat\), lngLat, luogo: true \}\)/);
  assert.match(leggi('js/core/analisi-territorio.js'), /!cliccabile\(e\)/);
  assert.match(pagina(), /document\.addEventListener\('scheda:apri-luogo', \(\) => \{ if \(!\$\('sp-pila'\)\.hidden\) \$\('sp-chiudi'\)\.click\(\); \}\)/);
  assert.match(pagina(), /clicRiservato: e => !e\?\.luogo &&/);
  assert.match(pagina(), /if \(e\.luogo \|\| !pila\.hidden \|\| barra\?\.clicRiservato\(e\)\) return;/);
  assert.match(leggi('js/spaccato/barra.js'), /cliccabile: e => !e\?\.luogo &&/);
});

test('Geoimage non nasconde la mappa a chi la sta usando, e RNDT a pila aperta porta i «Layer»', () => {
  assert.match(pagina(), /if \(!document\.body\.classList\.contains\('sp-layer'\)\) document\.body\.classList\.remove\('sp-mappa'\)/);
  assert.match(pagina(), /if \(!\$\('sp-pila'\)\.hidden && !document\.body\.classList\.contains\('sp-layer'\)\) \$\('sp-modifica'\)\.click\(\);/);
  assert.match(pagina(), /mappaPerGeoimage = false; \/\/ la pila si chiude/);
});

test('telefono a pila aperta: barra in riga, e nascosta con la guida aperta', () => {
  const css = leggi('css/spaccato.css');
  assert.match(css, /body\.spaccato\.sp-aperta:not\(\.sp-mappa\) #barra-strumenti \{ top: 196px; bottom: auto; flex-direction: row; \}/);
  assert.match(css, /strati3d-guida:not\(\[hidden\]\)\) #barra-strumenti \{ visibility: hidden; \}/);
});

test('aprire un link non lascia in giro il ritorno di un giro precedente', () => {
  assert.match(pagina(), /if \(!passaggio && performance\.getEntriesByType\('navigation'\)\[0\]\?\.type !== 'reload'\) scartaRitorno\(sessione\);/);
});

test('tooltip dello Spaccato: stile della mappa, non di «Strati in 3D»', () => {
  const js = readFileSync(new URL('../../js/spaccato/tooltip.js', import.meta.url), 'utf8');
  assert.doesNotMatch(js, /strati3d-tip|strati-tooltip-corpo/);
  assert.match(js, /mappa-tooltip-sezione/);
  assert.match(js, /export function testata/);
});

test('Spaccato: interruttore «Etichette» spento all’avvio, nascosto sul telefono', () => {
  assert.match(html(), /id="sp-etichette" aria-pressed="false" data-i18n="spaccato\.etichette"/);
  assert.match(leggi('css/spaccato.css'), /@media \(max-width: 720px\)[\s\S]*#sp-etichette, \.sp-etichette \{ display: none/);
  assert.doesNotMatch(leggi('css/spaccato.css'), /\.sp-etichette svg/); // prenderebbe anche le icone delle schede
  for (const l of ['it', 'en']) for (const k of ['spaccato.etichette', 'spaccato.elementi']) assert.ok(JSON.parse(leggi(`js/locales/${l}.json`))[k], `${l} ${k}`);
});

test('etichette: se il CSS le nasconde (telefono) non toccano l’inquadratura della pila', () => {
  assert.match(leggi('js/spaccato/etichette.js'), /offsetParent/);
});
