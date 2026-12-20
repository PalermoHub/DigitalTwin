// Menu del sito, definito qui una volta sola e usato da tutte le pagine statiche (home, About, Guida, Fonti, Privacy, Plugin, Geoimage, Modalità emergenza, Digital Twin, Presentazione).
// La mappa (mappa.html) ha le stesse voci come pulsanti, pilotati da js/app.js.
import { applicaDom, t, lingua } from './i18n.js';
import { precaricaMappaARiposo } from './precarica-mappa.js';
import { svgIcona } from './icone.js';

// Nessun testo italiano qui: etichette e suggerimenti vengono dai dizionari (chiave e chiave + «.tip»).
const voce = (href, chiave, extra = '') =>
  `<a ${extra}href="${href}" data-i18n-title="${chiave}.tip" data-i18n="${chiave}" title="${t(`${chiave}.tip`)}">${t(chiave)}</a>`;
const scheda = (href, nome, extra = '') => voce(href, `html.menu.${nome}`, `${extra}data-scheda="${nome}" `);
const tendina = (id, chiaveAria, principale, voci) => `
  <div id="${id}" class="menu-tendina menu-diviso">
    ${principale}
    <button type="button" id="${id}-toggle" class="menu-tendina-toggle" aria-haspopup="true" aria-expanded="false" aria-controls="${id}-lista" data-i18n-aria="${chiaveAria}" aria-label="${t(chiaveAria)}"></button>
    <div id="${id}-lista" class="menu-tendina-lista">
      ${voci.join('\n      ')}
    </div>
  </div>`;

// Costruito a ogni richiesta, dopo il caricamento dei dizionari (le etichette si risolvono con la lingua scelta).
export const menuHtml = () => `
  <p class="menu-gruppo" data-gruppo="guide" data-i18n="html.menu.gruppo.guide">${t('html.menu.gruppo.guide')}</p>
  <p class="menu-gruppo" data-gruppo="info" data-i18n="html.menu.info">${t('html.menu.info')}</p>
  ${voce('index.html', 'home.menu.home', 'id="link-home" ')}
  ${scheda('mappa.html', 'mappa')}
  ${scheda('digitaltwin.html', 'digitaltwin')}${tendina('menu-guide', 'html.menu.gruppo.altreguide',
    scheda('guida.html', 'guida'), [scheda('plugin.html', 'plugin'), scheda('geoimage.html', 'geoimage'), scheda('emergenza.html', 'emergenza')])}
  ${scheda('fonti.html', 'fonti')}${tendina('menu-altro', 'html.menu.gruppo.altro',
    scheda('about.html', 'about'), [voce('presentazione.html', 'html.menu.presentazione', 'id="link-presentazione" '), scheda('privacy.html', 'privacy')])}`;

// Icona di ogni voce (la vede solo il menù del telefono): per data-scheda, o per id dove la voce non ne ha.
const ICONE = { home: 'casa', mappa: 'mappa', digitaltwin: 'base', guida: 'info', plugin: 'esterno', geoimage: 'tavolozza', emergenza: 'allerta', fonti: 'copia', about: 'fumetto', presentazione: 'monumento', privacy: 'vincolo' };
function aggiungiIcone(menu) {
  for (const a of menu.querySelectorAll('a')) {
    const nome = ICONE[a.dataset.scheda ?? (a.id === 'link-home' ? 'home' : a.id.replace('link-', ''))];
    if (nome) a.insertAdjacentHTML('afterbegin', `<span class="menu-icona" aria-hidden="true">${svgIcona(nome, 20)}</span>`);
  }
}

// pagina corrente dall'URL: «/DigitalTwin/guida.html» → «guida.html»; la radice del sito è la home
export const paginaCorrente = (percorso = location.pathname) => percorso.split('/').pop() || 'index.html';

// Riempie <nav id="menu-info"> e segna la voce della pagina in cui siamo (aria-current="page").
export function creaMenuSito(menu = document.getElementById('menu-info'), pagina = paginaCorrente()) {
  menu.innerHTML = menuHtml();
  applicaDom(menu);
  aggiungiIcone(menu);
  menu.querySelector(`a[href="${pagina}"]`)?.setAttribute('aria-current', 'page');
  if (pagina !== 'index.html' && typeof window !== 'undefined') precaricaMappaARiposo(window, lingua()); // la home lo fa da sé
  return menu;
}

// Fino a 1180 px tutta la riga di una tendina apre la lista: la voce principale vi compare come prima sottovoce (copia nascosta su desktop).
export function duplicaPrincipale(tendina) {
  const copia = tendina.firstElementChild.cloneNode(true);
  copia.removeAttribute('id');
  copia.classList.add('menu-solo-stretto');
  tendina.querySelector('.menu-tendina-lista').prepend(copia);
}

// Le tendine del menu (una aperta alla volta). Restituisce la funzione che le chiude, tranne `salvo`.
export function collegaTendine(menu) {
  const tendine = [...menu.querySelectorAll('.menu-tendina')];
  tendine.forEach(duplicaPrincipale);
  const chiudi = salvo => tendine.forEach(el => {
    if (el === salvo) return;
    el.classList.remove('aperta'); el.querySelector('.menu-tendina-toggle').setAttribute('aria-expanded', 'false');
  });
  tendine.forEach(el => el.querySelector('.menu-tendina-toggle').addEventListener('click', () => {
    chiudi(el);
    el.querySelector('.menu-tendina-toggle').setAttribute('aria-expanded', String(el.classList.toggle('aperta')));
  }));
  document.addEventListener('click', e => chiudi(e.target.closest('.menu-tendina')));
  return chiudi;
}

// Il pulsante del menu dove le voci non stanno in riga. Restituisce la funzione che lo chiude.
export function collegaMenuMobile(menu, toggle, chiudiTendine) {
  toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', String(menu.classList.toggle('aperto'))));
  return () => { menu.classList.remove('aperto'); toggle.setAttribute('aria-expanded', 'false'); chiudiTendine(); };
}

// L'interruttore del tema nella testata comanda il pulsante della barra strumenti e ne segue lo stato.
export function collegaInterruttoreTema(interruttore, bottoneTema) {
  const mostra = scuro => interruttore.setAttribute('aria-checked', String(scuro));
  mostra(document.documentElement.dataset.tema === 'scuro');
  interruttore.addEventListener('click', () => bottoneTema.click());
  document.addEventListener('tema', e => mostra(e.detail));
}
