// Pagina «Spaccato 3D»: si sceglie un cerchio o una zona sulla foto aerea, poi gli strati di quell'area si aprono in una pila
// 3D con gli elementi cliccabili. Ci si arriva anche dal tasto «Strati 3D» della mappa.
import { creaAttesa } from './core/attesa.js';
import { t } from './core/i18n.js';
import { CENTRO, LIMITI, STILE_AVVIO, impostaCatalogo } from './core/config.js';
import { caricaCatalogo } from './core/catalogo.js';
import { collegaBarra } from './spaccato/barra.js';
import { collegaStrumenti } from './core/strumenti.js';
import { creaMenuSito, collegaTendine, collegaMenuMobile, collegaInterruttoreTema } from './core/menu-sito.js';
import { logoPalermoHub } from './core/logo-pahub.js';
import { creaDifferiti } from './core/differiti.js';
import { traduciModuli } from './core/traduci-moduli.js';
import { gruppiStrati, unisciTerreno, layerDaInterrogare } from './core/strati-3d-modello.js';
import { eBase, usaFotoRegione } from './layers/base.js';
import { mostraCerchio, nascondiCerchio } from './core/cerchio-raggio.js';
import { caricaAree } from './core/stampa-aree.js';
import { collegaScheda } from './core/scheda.js';
import { collegaRail } from './core/rail.js';
import { creaPannelliExtra, pulsantiPannelliTelefono } from './core/pannelli-destra.js';
import { RAGGIO, limitaRaggio, inMetri, riquadro, elementi, chiaveElemento, CON_DATI, areaZone, contornoCerchio, anelliScelti, uplDaZona } from './spaccato/modello.js';
import { MODULI, DIFFERITI } from './spaccato/moduli.js';
import { creaSonda, ripiegoFoto } from './spaccato/sonda.js';
import { creaScena } from './spaccato/scena.js';
import { creaTooltipPila, marchioDi } from './spaccato/tooltip.js';
import { creaEtichette } from './spaccato/etichette.js';
import { creaNavigazione } from './spaccato/navigatore.js';
import { creaLegendePila } from './spaccato/legende.js';
import { orientaVista } from './layers/edifici-orientamenti.js';
import { leggiArrivo, segnaRitorno, scartaRitorno, conLink } from './core/passaggio-3d.js';
import { preparaCondivisione } from './core/condivisione.js';
import { applica, raccogli } from './core/condivisione-stato.js';
import { codifica, costruisciLink } from './core/condivisione-codec.js';
import { collegaMenuCondivisione } from './core/condivisione-menu.js';
import { parametriArea, leggiArea, daApplicare } from './spaccato/link.js';
import { segnala } from './core/pannello.js';

const $ = id => document.getElementById(id);
const scelta = $('sp-scelta'), pila = $('sp-pila'), elenco = $('sp-elenco'), apri = $('sp-apri'), stato = $('sp-stato');
const cursore = $('sp-raggio'), metri = $('sp-metri'), scheda = $('scheda'), velo = $('sp-velo');
// un punto lasciato nell'indirizzo da una scheda precedente riaprirebbe la scheda da sola
const territorio = $('sp-territorio');
const url = new URL(location.href);
const perso = url.searchParams.has('perso'); // la mappa non è riuscita a passare layer e filtri
if (url.searchParams.has('scheda') || perso) {
  for (const k of ['scheda', 'tab', 'perso']) url.searchParams.delete(k);
  history.replaceState(history.state, '', url);
}

maplibregl.addProtocol('pmtiles', new pmtiles.Protocol().tile);
const map = new maplibregl.Map({
  container: 'mappa', style: STILE_AVVIO, center: CENTRO, zoom: 15, maxZoom: 22, maxBounds: LIMITI, hash: true, attributionControl: { compact: true },
});
// come nella mappa principale: scala, logo e cursore dello zoom
map.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 120 }), 'bottom-right');
map.addControl(logoPalermoHub(), 'bottom-right');
collegaStrumenti(map);
// testata: il menu di tutte le pagine, con l'interruttore del tema che comanda il pulsante della barra strumenti
const menu = creaMenuSito(document.getElementById('menu-info'), 'mappa.html');
collegaMenuMobile(menu, document.getElementById('menu-info-toggle'), collegaTendine(menu));
collegaInterruttoreTema(document.getElementById('switch-tema'), document.getElementById('btn-tema'));
// piede: le coordinate sotto il puntatore, o al centro della mappa
let puntatore = null;
const aggiornaCoord = () => {
  const c = puntatore ?? map.getCenter();
  document.getElementById('piede-coord').textContent = `${c.lat.toFixed(4)}, ${c.lng.toFixed(4)} · zoom ${map.getZoom().toFixed(1)}`;
};
map.on('mousemove', e => { puntatore = e.lngLat; aggiornaCoord(); });
map.getCanvas().addEventListener('mouseleave', () => { puntatore = null; aggiornaCoord(); });
map.on('move', () => { if (!puntatore) aggiornaCoord(); });
aggiornaCoord();
// i crediti della mappa partono chiusi: MapLibre li apre da sé al primo testo, qui si richiudono quella volta sola
new MutationObserver((_, osservatore) => {
  const crediti = map.getContainer().querySelector('.maplibregl-ctrl-attrib.maplibregl-compact-show');
  if (!crediti) return;
  osservatore.disconnect();
  crediti.classList.remove('maplibregl-compact-show');
  crediti.removeAttribute('open');
}).observe(map.getContainer(), { subtree: true, attributes: true, attributeFilter: ['class'] });
const sonda = creaSonda(map);
const tooltip = creaTooltipPila($('sp-tela'), map, MODULI);
// le schede fisse degli strati: l'interruttore vale finché la pagina resta aperta, anche se la pila si ricostruisce
let pianiInScena = [];
const etichette = creaEtichette($('sp-tela'), {
  nomeDi: id => {
    const p = pianiInScena.find(x => x.id === id), n = p?.elementi.length;
    return p && { testo: p.nome, sotto: n ? t('spaccato.elementi', { n }) : '', cliccabile: !!n, attivo: attivo === id, marchio: marchioDi(p.livelli) };
  },
  suClic: id => attivaStrato(id),
  suCornice: margini => scena?.cornice(margini),
});
$('sp-etichette').addEventListener('click', e => {
  const si = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', String(si));
  etichette.accendi(si);
});
traduciModuli(MODULI);
usaFotoRegione();
const differiti = creaDifferiti(map, {});
window.dt = {
  map, moduli: Object.fromEntries(MODULI.map(m => [m.id, m])), differitiPronti: false,
  differiti: () => window.dt.differitiPronti ? Promise.resolve() : differiti.tutti().then(() => { window.dt.differitiPronti = true; }),
  // scegliendo il punto, il clic sulla mappa non apre la scheda
  clicRiservato: e => !e?.luogo && (pila.hidden || document.body.classList.contains('sp-mappa')),
};
let esterni = null; // il ripristino dei layer aggiunti a mano
// arrivo dal tasto «Strati 3D»: finché lo stato della mappa non è applicato, «Apri gli strati» resta spento
const sessione = (() => { try { return window.sessionStorage; } catch { return null; } })();
const arrivo = leggiArrivo(sessione, window.history);
const passaggio = arrivo?.passaggio ?? null;
// oppure da un link «Condividi» dello Spaccato, che porta anche l'area
const area = leggiArea(location.search);
let statoLink = null;
let inArrivo = !!passaggio || area.presente;
let barra = null; // le voci della barra di sinistra: pronta insieme alla mappa
// i pannelli di destra, uno alla volta come nella mappa principale: «Strati» di questa pagina, poi la scheda e il catalogo
const extra = creaPannelliExtra(map, {
  segnala,
  filtra: f => barra?.filtraParole(f) ?? null,
  cercaOggetti: async testo => await barra?.cercaOggetti(testo) ?? [],
});
window.dt.geoimage ??= extra.geoimage;
const rail = collegaRail($('rail-pannelli'), [
  { id: 'strati', etichetta: t('html.strati.titolo'), pannello: $('sp-strati') },
  { id: 'scheda', etichetta: t('app.rail.scheda'), pannello: scheda },
  { id: 'rndt', etichetta: 'RNDT', pannello: $('rndt-pannello'), apri: () => barra?.apriCatalogo(), chiudi: () => barra?.chiudiCatalogo() },
  ...extra.voci,
]);
document.addEventListener('scheda:mostra', () => rail.mostra('scheda'));
document.addEventListener('scheda:vai', () => rail.mostra('scheda'));
// «apri questo luogo» di Talia: si guarda sulla mappa, non dentro l'area già aperta
document.addEventListener('scheda:apri-luogo', () => { if (!$('sp-pila').hidden) $('sp-chiudi').click(); });
// dalla scheda: Talia si apre (creata al primo uso) e racconta il luogo
document.addEventListener('talia:racconta', async e => {
  await extra.chatBot.apri();
  rail.mostra('chatbot');
  document.dispatchEvent(new CustomEvent('talia:racconta-pronto', { detail: e.detail }));
});
// le guide citate da Talia sono pagine a sé: si aprono senza lasciare lo Spaccato
document.addEventListener('guida:apri', ({ detail: { scheda: nome, sezione } }) => window.open(`${nome}.html${sezione ? `#${sezione}` : ''}`, '_blank', 'noopener'));
// Barra degli strumenti: i tasti che usano la mappa valgono solo quando la si vede
const mappaVisibile = () => !document.body.classList.contains('sp-aperta') || document.body.classList.contains('sp-mappa');
const btnTabella = $('btn-tabella'), btnSv = $('btn-streetview'), btnChat = $('btn-chatbot');
// la Tabella (circa 80 KB di moduli) si carica al primo clic, che poi la comanda da sé
let tabella = null, tabellaPronta = null;
const caricaTabella = () => tabellaPronta ??= import('./core/tabella/index.js')
  .then(({ collegaTabella }) => (tabella = collegaTabella(map, { pulsante: btnTabella })))
  .catch(e => { tabellaPronta = null; segnala(t('app.tabella.errore', { msg: e.message })); });
window.dt.tabella = { apri: () => caricaTabella().then(() => tabella?.apri()) };
btnTabella.addEventListener('click', () => { if (!tabellaPronta) window.dt.tabella.apri(); }, { capture: true });
new MutationObserver(() => {
  const visibile = mappaVisibile();
  if (!visibile) {
    if (tabella?.aperta()) tabella.chiudi();
    if (btnSv.getAttribute('aria-pressed') === 'true') btnSv.click();
  }
  for (const b of [btnTabella, btnSv, btnTabellaM]) b.disabled = !visibile;
}).observe(document.body, { attributes: true, attributeFilter: ['class'] });
// vista iniziale e posizione muovono la mappa: a pila aperta si torna prima alla scelta dell'area
for (const id of ['btn-home', 'btn-posizione']) $(id).addEventListener('click', () => { if (!mappaVisibile()) $('sp-chiudi').click(); }, { capture: true });
// il catalogo sta con i «Layer» aperti: nella pila si aprono insieme
$('btn-rndt').addEventListener('click', () => {
  if (!$('sp-pila').hidden && !document.body.classList.contains('sp-layer')) $('sp-modifica').click();
  rail.commuta('rndt');
});
btnChat.addEventListener('click', () => rail.commuta('chatbot'));
new MutationObserver(() => btnChat.setAttribute('aria-pressed', String(!$('chatbot-pannello').hidden && !$('chatbot-pannello').classList.contains('collassato'))))
  .observe($('chatbot-pannello'), { attributes: true, attributeFilter: ['hidden', 'class'] });

// Telefono: la barra di destra non c'è, i pannelli si aprono dal foglio «Strati»
const btnTabellaM = Object.assign(document.createElement('button'), { type: 'button', id: 'btn-tabella-m', className: 'btn-pannello-mobile', title: t('html.btn.tabella') });
btnTabellaM.innerHTML = `${btnTabella.querySelector('svg').outerHTML}<span class="et">${t('tab.tabella')}</span>`;
btnTabellaM.addEventListener('click', () => { document.body.classList.remove('strati-aperti'); window.dt.tabella.apri(); });
const ripiega = si => {
  $('sp-nav').classList.toggle('sp-ripiegato', si);
  $('sp-ripiega').setAttribute('aria-expanded', String(!si));
};
$('sp-ripiega').addEventListener('click', () => ripiega(!$('sp-nav').classList.contains('sp-ripiegato')));
let eraAperta = false;
new MutationObserver(() => {
  const aperta = document.body.classList.contains('sp-aperta');
  if (aperta && !eraAperta && matchMedia('(max-width: 720px)').matches) {
    ripiega(true);
    if (!$('legende-box').classList.contains('ridotta')) $('legende-riduci').click();
  }
  eraAperta = aperta;
}).observe(document.body, { attributes: true, attributeFilter: ['class'] });

// Geoimage lavora sulla mappa: aperto a pila aperta la mostra, chiuso restituisce la pila
let mappaPerGeoimage = false;
const pannelloGeo = $('geoimage-pannello');
new MutationObserver(() => {
  const aperto = !pannelloGeo.hidden && !pannelloGeo.classList.contains('collassato');
  if (aperto && !$('sp-pila').hidden && !document.body.classList.contains('sp-mappa')) { mappaPerGeoimage = true; document.body.classList.add('sp-mappa'); }
  else if (!aperto && mappaPerGeoimage) {
    mappaPerGeoimage = false;
    // con i «Layer» aperti (scelta delle zone) la mappa serve ancora
    if (!document.body.classList.contains('sp-layer')) document.body.classList.remove('sp-mappa');
  }
}).observe(pannelloGeo, { attributes: true, attributeFilter: ['hidden', 'class'] });
// il pannello di destra copre la mappa: cerchio e zone si inquadrano nella parte libera (sul telefono sta in basso)
function margini() {
  if (matchMedia('(max-width: 720px)').matches) return { top: 70, left: 16, right: 16, bottom: $('sp-scelta').offsetHeight + 24 };
  const coperto = [...document.querySelectorAll('#sp-scelta, #rail-pannelli')].reduce((w, e) => w + e.offsetWidth, 0);
  const sinistra = $('pannello').getBoundingClientRect().right; // con un tab aperto copre anche quello
  return { top: 40, bottom: 40, left: Math.max(60, sinistra + 24), right: coperto + 24 };
}
let centro = null;
let raggio = limitaRaggio(RAGGIO.iniziale);
let gruppi = null; // zone amministrative
const scelte = new Set(); // nomi delle UPL spuntate
const inZone = () => territorio.value === 'zone' && !!gruppi;
const disegnaCerchio = () => {
  metri.textContent = `${raggio} m`;
  if (!map.getLayer('base-regione')) return;
  if (inZone()) return nascondiCerchio(map);
  if (centro) mostraCerchio(map, centro, raggio);
};
// la mappa si riempie come quella principale: stessi moduli, stesso catalogo, stesso pannello «Layer»
const pronta = new Promise(ok => map.once('load', ok)).then(async () => {
  statoLink = (await preparaCondivisione(window)).stato; // un link porta le preferenze del mittente
  const catalogo = await caricaCatalogo().catch(() => null);
  if (catalogo) impostaCatalogo(catalogo);
  for (const m of MODULI) { if (DIFFERITI.has(m.id)) differiti.aggiungi(m); else m.aggiungiSorgenti(map); }
  for (const m of MODULI) m.aggiungiLayer(map);
  barra = collegaBarra(map, MODULI, { suZona, inZona: () => inZone() && pilaModificabile() });
  ripiegoFoto(map, 'regione-r');
  collegaScheda(map, MODULI, scheda, { rndt: barra.interrogazione });
  esterni = barra.ripristina();
  await caricaGruppi();
  scegliPunto(map.getCenter()); // il centro del cerchio è pronto anche quando si parte dalle zone
  impostaTerritorio();
  // sugli schermi larghi i due pannelli stanno insieme: i filtri di zona si vedono subito
  if (inZone() && window.innerWidth >= 1280) apriFiltri();
  // come in app.js: i dati di alcuni moduli arrivano con `avvia`, quelli differiti alla prima interazione
  const primaInterazione = new AbortController();
  for (const evento of ['pointerdown', 'wheel', 'keydown', 'touchstart']) {
    window.addEventListener(evento, () => { primaInterazione.abort(); window.dt.differiti(); }, { capture: true, passive: true, signal: primaInterazione.signal });
  }
  const esiti = await Promise.allSettled(MODULI.filter(m => m.avvia && !DIFFERITI.has(m.id)).map(m => m.avvia(map)));
  for (const e of esiti) if (e.status === 'rejected') console.warn(e.reason);
  barra.collegaLinea();
  $('barra-gruppi').append(...pulsantiPannelliTelefono(rail), btnTabellaM);
  extra.geoimage.ripristina(); // la mappa storica di Geoimage, se c'era
});

// Il punto è la crocetta al centro del cerchio: si sposta afferrando il cerchio in un punto qualsiasi (fuori si sposta
// la mappa) oppure con un clic. La crocetta si vede soltanto: non intercetta il puntatore.
const crocetta = Object.assign(document.createElement('div'), { className: 'sp-crocetta' });
const segno = new maplibregl.Marker({ element: crocetta });
function scegliPunto({ lng, lat }) {
  centro = { lng, lat };
  apri.disabled = inArrivo;
  if (territorio.value === 'cerchio') segno.setLngLat(centro).addTo(map);
  map.off('click', segno._onMapClick); // con i clic generati dal codice andrebbe in errore (vedi core/scheda.js)
  disegnaCerchio();
}
const nelCerchio = p => !inZone() && centro && Math.hypot(...inMetri([p.lng, p.lat], centro)) <= raggio;
let presa = null; // scarto tra il dito e il centro, mentre si trascina
const afferra = e => {
  if (!pila.hidden || (e.points?.length ?? 1) > 1 || !nelCerchio(e.lngLat)) return; // due dita: zoom della mappa
  e.preventDefault(); // la mappa resta ferma, si muove il cerchio
  presa = { lng: centro.lng - e.lngLat.lng, lat: centro.lat - e.lngLat.lat };
};
const trascina = e => {
  if (presa) scegliPunto({ lng: e.lngLat.lng + presa.lng, lat: e.lngLat.lat + presa.lat });
  else map.getCanvas().style.cursor = nelCerchio(e.lngLat) ? 'move' : '';
};
const lascia = () => { presa = null; };
map.on('mousedown', afferra);
map.on('touchstart', afferra);
map.on('mousemove', trascina);
map.on('touchmove', trascina);
for (const evento of ['mouseup', 'touchend', 'touchcancel']) window.addEventListener(evento, lascia);
map.on('click', e => {
  if (e.luogo || !pila.hidden || barra?.clicRiservato(e)) return;
  if (!inZone()) scegliPunto(e.lngLat); // in zona il clic sceglie nei filtri (core/analisi-territorio.js)
});
cursore.addEventListener('input', () => {
  raggio = limitaRaggio(cursore.value);
  disegnaCerchio();
  if (centro) map.fitBounds(riquadro(centro, raggio * 1.5), { duration: 200, padding: margini() });
});
disegnaCerchio();

// Territorio: zone amministrative oppure cerchio. La zona si sceglie con i filtri Circoscrizione / Quartiere / UPL
// (o con un clic sulla mappa); «+ Aggiungi» e «− Togli» compongono un'area di più zone.
const UPL = 'sp-upl';
const raccolta = () => ({
  type: 'FeatureCollection',
  features: gruppi.upl.filter(u => scelte.has(u.nome)).map(u => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [u.anello] } })),
});
// sulla mappa restano colorate le UPL già aggiunte
function mostraUpl(visibili) {
  if (!map.getSource(UPL)) {
    if (!visibili) return;
    map.addSource(UPL, { type: 'geojson', data: raccolta() });
    map.addLayer({ id: UPL, type: 'fill', source: UPL, paint: { 'fill-color': '#ffd000', 'fill-opacity': 0.4 } });
    map.addLayer({ id: `${UPL}-linea`, type: 'line', source: UPL, paint: { 'line-color': '#e6007e', 'line-width': 1.5 } });
  }
  map.getSource(UPL).setData(visibili ? raccolta() : { type: 'FeatureCollection', features: [] });
}
const zonaNeiFiltri = () => (gruppi && barra ? uplDaZona(gruppi, barra.zona.corrente()) : []);
const pilaModificabile = () => pila.hidden || document.body.classList.contains('sp-layer');
const areaPronta = () => scelte.size > 0 || zonaNeiFiltri().length > 0;
function aggiornaZone() {
  if (!inZone()) return;
  const corrente = zonaNeiFiltri().length;
  $('sp-piu').disabled = !corrente;
  $('sp-meno').disabled = !corrente || !scelte.size;
  $('sp-svuota').disabled = !scelte.size;
  const testo = scelte.size ? t(corrente ? 'spaccato.sommaAttesa' : 'spaccato.sommaZone', { n: scelte.size }) : t(corrente ? 'spaccato.sommaUna' : 'spaccato.sommaVuota');
  for (const p of document.querySelectorAll('.sp-somma-stato')) p.textContent = testo;
  if (pila.hidden) apri.disabled = inArrivo || !areaPronta();
  mostraUpl(true);
}
function inquadra(zone) {
  if (!zone.length || !pilaModificabile()) return;
  const bbox = zone.map(z => z.bbox);
  map.fitBounds([[Math.min(...bbox.map(b => b[0])), Math.min(...bbox.map(b => b[1]))], [Math.max(...bbox.map(b => b[2])), Math.max(...bbox.map(b => b[3]))]], {
    duration: 200,
    padding: margini(),
  });
}
// a ogni cambio dei filtri; l'inquadratura rifà quella dei filtri, che non conosce il pannello di destra
function suZona() {
  if (!inZone()) return;
  aggiornaZone();
  inquadra(zonaNeiFiltri());
}
// somma (o sottrae) la zona dei filtri e li riporta a «Tutte», pronti per la zona successiva
function somma(si) {
  for (const u of zonaNeiFiltri()) scelte[si ? 'add' : 'delete'](u.nome);
  barra.zona.reimposta();
}
$('sp-piu').addEventListener('click', () => somma(true));
$('sp-meno').addEventListener('click', () => somma(false));
$('sp-svuota').addEventListener('click', () => { scelte.clear(); barra.zona.reimposta(); aggiornaZone(); });
function apriFiltri() {
  if ($('gruppo-filtri')?.hidden) $('btn-gruppo-filtri').click();
}
async function caricaGruppi() {
  if (gruppi) return;
  const letti = Object.fromEntries((await caricaAree()).map(g => [g.id, g.unita]));
  if (letti.circoscrizioni && letti.quartieri && letti.upl) gruppi = letti;
}
function impostaTerritorio() {
  if (territorio.value === 'zone' && !gruppi) {
    stato.textContent = t('spaccato.errore');
    territorio.value = 'cerchio';
  } else stato.textContent = '';
  const zone = territorio.value === 'zone';
  $('sp-cerchio').hidden = zone;
  $('sp-campi-zona').hidden = !zone;
  $('sp-somma').hidden = !zone;
  $('sp-aiuto').dataset.i18n = zone ? 'spaccato.aiutoZona' : 'spaccato.aiuto';
  $('sp-aiuto').textContent = t($('sp-aiuto').dataset.i18n);
  if (zone) {
    segno.remove();
    disegnaCerchio();
    aggiornaZone();
    inquadra(scelte.size ? gruppi.upl.filter(u => scelte.has(u.nome)) : gruppi.circoscrizioni);
  } else {
    if (gruppi) mostraUpl(false);
    scegliPunto(map.getCenter());
  }
}
territorio.addEventListener('change', async () => {
  await pronta;
  if (territorio.value === 'zone') await caricaGruppi();
  else barra.zona.reimposta(); // il cerchio non eredita maschera e filtro della zona
  impostaTerritorio();
});
// «Scegli il territorio»: apre i filtri; nella pila riporta in vista la mappa, poi «Aggiorna la pila»
$('sp-apri-zone').addEventListener('click', () => {
  if (!pila.hidden) {
    if (!scheda.hidden) scheda.querySelector('.scheda-x')?.click();
    sonda.ripristina(); // dopo le foto la mappa ha ancora la misura del riquadro di cattura
    document.body.classList.add('sp-layer', 'sp-mappa'); // per scegliere le zone serve la mappa
    mostraUpl(true);
    inquadra(gruppi.upl.filter(u => scelte.has(u.nome)));
  }
  if (matchMedia('(max-width: 720px)').matches) document.body.classList.add('strati-aperti');
  apriFiltri();
});

let scena = null, richiesta = 0;
let attivaStrato = () => {}; // la definisce `riempiElenco`
const navigazione = creaNavigazione($('sp-tela'), {
  scena: () => scena, gira: $('sp-gira'), alto: $('sp-alto'),
  attiva: () => !pila.hidden && !document.body.classList.contains('sp-layer'),
});

// gli strati accesi nel pannello, nell'ordine di disegno della mappa (il primo sta sotto)
function strati() {
  const tutti = [...MODULI.flatMap(m => m.strati), ...barra.dinamici()];
  const acceso = id => !!document.getElementById(`strato-${id}`)?.checked;
  return unisciTerreno(gruppiStrati(map.getStyle().layers, tutti, acceso, eBase)).filter(g => !g.altri);
}
function nomeStrato(g) {
  if (g.base) return t('spaccato.foto');
  if (g.terreno) return t('strati3d.terreno');
  const testo = document.getElementById(`strato-${g.id}`)?.closest('label')?.textContent || g.etichetta || g.id;
  return testo.replace(/\s*\([^)]*zoom[^)]*\)/i, '').replace(/\s+/g, ' ').trim();
}

const areaScelta = () => (inZone() ? areaZone(anelliScelti(gruppi, scelte)) : { centro, raggio, contorni: [contornoCerchio(raggio)] });
let fatti = new Map(); // dischi già pronti: cambiando i layer si fotografano solo quelli nuovi
let areaPila = null, piani = [], contesto = null;
const LARGO_CONTESTO = 2.5; // lato del quadrato di contesto rispetto a quello dell'area
const nascosti = new Set(['reale']); // strati spenti con l'occhio: restano tali quando la pila si ricostruisce
let attivo = null;

async function preparaPiani(area, gruppi) {
  const tot = gruppi.filter(g => !g.base).length + 1; // la foto più i dischi degli strati
  const avanzamento = (nome, fatti) => attesa.avanza(t('spaccato.preparo', { nome }), fatti / tot);
  // un disco si riusa se l'area e lo stile dei suoi layer non sono cambiati
  const stile = new Map(map.getStyle().layers.map(l => [l.id, l]));
  const chiave = (g, ids) => JSON.stringify([area, barra.statoFiltri(), g?.id ?? 'foto', ids.map(id => [id, map.getLayer(id) && map.getFilter(id), stile.get(id)?.paint])]);
  const nuovi = new Map();
  let pronti = false;
  const disco = async (k, crea) => {
    let p = fatti.get(k);
    if (!p) {
      if (!pronti) { pronti = true; await sonda.prepara(area.centro, area.raggio); }
      p = await crea();
    }
    nuovi.set(k, p);
    return p;
  };
  const base = gruppi.find(g => g.base)?.layers ?? [];
  // per primo: porta la mappa più lontano, poi `disco` la rimette sull'area
  const kContesto = chiave({ id: 'contesto' }, base);
  contesto = fatti.get(kContesto);
  if (!contesto) {
    avanzamento(t('spaccato.foto'), 0);
    await sonda.prepara(area.centro, area.raggio * LARGO_CONTESTO, true);
    contesto = { canvas: await sonda.cattura(base), ...sonda.angoli() };
  }
  nuovi.set(kContesto, contesto);
  const elenco = [await disco(chiave(null, base), async () => {
    avanzamento(t('spaccato.foto'), 0);
    return { id: 'foto', nome: t('spaccato.foto'), canvas: await sonda.cattura(base), elementi: [] };
  })];
  for (const g of gruppi.filter(g => !g.base)) {
    const livelli = [...new Set([...g.layers, ...layerDaInterrogare(g)])];
    elenco.push(await disco(chiave(g, livelli), async () => {
      const nome = nomeStrato(g);
      avanzamento(nome, elenco.length);
      // i layer estrusi non si fotografano (dall'alto sarebbero piatti): diventano volumi nella scena
      const estrusi = g.layers.filter(id => map.getLayer(id)?.type === 'fill-extrusion');
      const piatti = g.layers.filter(id => !estrusi.includes(id));
      const spilli = await sonda.spilli(piatti);
      const canvas = await sonda.cattura(piatti.filter(id => !spilli.tolti.includes(id)), layerDaInterrogare(g), spilli.layer);
      // senza geometrie (raster, mappe storiche) lo strato resta un'immagine: il disco c'è, ma non si clicca
      const dati = estrusi.length ? await sonda.volumi(estrusi) : sonda.features(g);
      const lista = elementi(dati ?? [], { ...area, chiave: chiaveElemento });
      return { id: g.id, strati: g.strati ?? [g.id], nome, canvas, spilli: spilli.elenco, livelli, soloImmagine: !dati, elementi: lista, mostraDati: g.id in CON_DATI, ...CON_DATI[g.id] };
    }));
  }
  fatti = nuovi;
  elenco.push({ id: 'reale', nome: t('spaccato.reale'), reale: true, elementi: [] });
  return elenco;
}

async function montaScena(inquadratura) {
  pianiInScena = piani;
  scena = await creaScena($('sp-tela'), {
    ...areaPila, piani, inquadratura, contesto,
    suDisegno: ancore => etichette.aggiorna(ancore),
    // rosa degli orientamenti e bussola seguono la pila
    suGiro: azimut => { $('sp-legende').dataset.azimut = azimut; orientaVista($('sp-legende'), azimut); navigazione.orienta(-azimut); },
    suAttiva: id => attivaStrato(id),
    suPunta: (elemento, id, lngLat, punto) => {
      const i = piani.findIndex(p => p.id === id);
      tooltip.punta(elemento, piani[i]?.livelli ?? [], lngLat, punto, piani[i]?.nome);
    },
    suBordo: (id, scegliibile, punto) => tooltip.nomina(piani.find(p => p.id === id)?.nome, scegliibile ? t('spaccato.bordo') : '', punto),
    suClic: (lngLat, id) => { const mia = ++richiesta; sonda.clic(lngLat, id, () => mia === richiesta && !pila.hidden); },
  });
  riempiElenco(piani);
}

function smontaScena() {
  richiesta++;
  tooltip.nascondi();
  etichette.svuota();
  if (!scheda.hidden) scheda.querySelector('.scheda-x')?.click(); // toglie anche il punto dall'indirizzo
  navigazione.ferma();
  scena?.distruggi();
  scena = null;
}

let inCorso = false, attesa = null;
// `daPila`: la pila è già aperta e cambiano i layer o le zone; si tiene l'inquadratura
async function costruisci(daPila) {
  if (inCorso) return;
  inCorso = true;
  apri.disabled = true;
  await pronta;
  if (inZone()) {
    // la zona lasciata nei filtri vale da sola; poi i filtri tornano a «Tutte», così non tagliano i dati dell'area
    if (!scelte.size) for (const u of zonaNeiFiltri()) scelte.add(u.nome);
    barra.zona.reimposta();
    if (!scelte.size) { apri.disabled = true; inCorso = false; return; }
  }
  const gruppiAccesi = strati();
  if (!daPila && !gruppiAccesi.some(g => !g.base)) {
    stato.textContent = t('spaccato.nessuno');
    apri.disabled = inCorso = false;
    return;
  }
  try {
    attesa = creaAttesa(t('spaccato.titolo'));
    velo.replaceChildren(attesa.nodo);
    velo.hidden = false;
    await window.dt.differiti();
    const area = areaScelta();
    const nuovi = await preparaPiani(area, gruppiAccesi);
    const inquadratura = scena?.inquadratura();
    nascosti.add('reale'); // scarica i tile e consuma quota: si riaccende solo dal suo occhio
    smontaScena();
    areaPila = area;
    piani = nuovi;
    pila.hidden = false;
    scelta.hidden = true;
    $('sp-nav').hidden = false;
    rail.mostra('strati');
    document.body.classList.add('sp-aperta');
    if (inZone()) $('sp-pila-zone').append($('sp-campi-zona'));
    await montaScena(inquadratura);
    if (!daPila) navigazione.apri();
    stato.textContent = '';
  } catch (errore) {
    console.error(errore);
    chiudiSpaccato();
    stato.textContent = t('spaccato.errore');
  } finally {
    velo.hidden = true;
    apri.disabled = inCorso = false;
    if (inZone()) apri.disabled = !areaPronta();
  }
}
const ricostruisci = () => costruisci(true);

const OCCHIO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
const TERRA = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>';
// gli strati appoggiati a terra: restano tali con «Aggiorna la pila», si azzerano chiudendo lo spaccato
const aTerra = new Set();
const bottone = (testo, classe, suClic) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: testo, className: classe });
  b.addEventListener('click', suClic);
  return b;
};

// Ogni strato ha il nome (lo rende cliccabile nella pila) e l'occhio (lo mostra o lo nasconde)
function riempiElenco(piani) {
  elenco.replaceChildren();
  $('sp-legende').replaceChildren();
  // in coda la foto attorno all'area: non è un piano, ma si accende e si spegne come gli strati
  const ordine = [...[...piani].reverse(), { id: 'contesto', nome: t('spaccato.contesto'), elementi: [] }];
  const righe = new Map();
  const attiva = id => {
    attivo = id;
    for (const [altro, r] of righe) r.nome.setAttribute('aria-pressed', String(altro === id));
    scena.attiva(id);
  };
  attivaStrato = id => {
    attiva(id);
    righe.get(id)?.riga.scrollIntoView({ block: 'nearest' });
  };
  const mostra = (id, si) => {
    const { riga, nome, occhio, legenda } = righe.get(id);
    if (legenda) legenda.hidden = !si;
    nascosti[si ? 'delete' : 'add'](id);
    riga.classList.toggle('sp-nascosto', !si);
    occhio.innerHTML = `${OCCHIO}${si ? '' : '<path d="M4 4l16 16"/>'}</svg>`;
    occhio.title = t(si ? 'spaccato.nascondi' : 'spaccato.mostra', { nome: nome.dataset.nome });
    occhio.setAttribute('aria-label', occhio.title);
    scena.visibile(id, si);
  };
  const appoggia = (id, si) => {
    const { nome, terra } = righe.get(id);
    aTerra[si ? 'add' : 'delete'](id);
    terra.setAttribute('aria-pressed', String(si));
    terra.title = t(si ? 'spaccato.solleva' : 'spaccato.aTerra', { nome: nome.dataset.nome });
    scena.aTerra(id, si);
  };
  // resta cliccabile uno strato visibile: se quello scelto sparisce, tocca al primo dall'alto che ha elementi
  const riassegna = () => {
    if (attivo && !nascosti.has(attivo)) return;
    attiva(ordine.find(p => p.elementi.length && !nascosti.has(p.id))?.id ?? null);
  };
  // «Mostra tutti» non accende la città reale: scarica i tile e consuma quota, si accende solo dal suo occhio
  const tutti = si => { for (const id of righe.keys()) if (!(si && id === 'reale')) mostra(id, si); riassegna(); };
  const comandi = Object.assign(document.createElement('div'), { className: 'sp-riga' });
  comandi.append(bottone(t('spaccato.tutti'), '', () => tutti(true)), bottone(t('spaccato.nessunoVisibile'), '', () => tutti(false)));
  elenco.append(comandi);
  const legendaDi = creaLegendePila(MODULI);
  for (const p of ordine) {
    const cliccabile = p.elementi.length > 0;
    const fisso = p.id === 'foto' || p.id === 'contesto' || p.reale; // niente elementi da cliccare
    const testo = fisso ? p.nome : cliccabile ? `${p.nome} (${p.elementi.length})` : t(p.soloImmagine ? 'spaccato.immagine' : 'spaccato.vuoto', { nome: p.nome });
    const riga = Object.assign(document.createElement('div'), { className: 'sp-riga' });
    const nome = bottone(testo, 'sp-nome', () => { mostra(p.id, true); attiva(p.id); });
    nome.disabled = fisso;
    Object.assign(nome.dataset, { strato: p.id, nome: p.nome });
    const occhio = bottone('', 'sp-occhio', () => { mostra(p.id, nascosti.has(p.id)); riassegna(); });
    const legenda = p.strati && legendaDi(p.strati);
    // la foto aerea è il suolo e quella attorno non è un piano della pila: niente pulsante
    const terra = p.id !== 'foto' && p.id !== 'contesto' && bottone('', 'sp-occhio sp-terra', () => appoggia(p.id, !aTerra.has(p.id)));
    if (terra) {
      terra.innerHTML = TERRA;
      terra.setAttribute('aria-label', t('spaccato.aTerra', { nome: p.nome }));
    }
    righe.set(p.id, { riga, nome, occhio, terra, legenda });
    riga.append(nome, ...(terra ? [terra] : []), occhio);
    elenco.append(riga);
    if (legenda) $('sp-legende').append(legenda);
    mostra(p.id, !nascosti.has(p.id));
    if (terra) appoggia(p.id, aTerra.has(p.id));
  }
  if (!righe.get(attivo)?.nome || !piani.find(p => p.id === attivo)?.elementi.length) attivo = null;
  if (attivo && !nascosti.has(attivo)) attiva(attivo);
  else riassegna();
}

function chiudiSpaccato() {
  mappaPerGeoimage = false; // la pila si chiude: la mappa non è più «prestata» a Geoimage
  smontaScena();
  fatti = new Map(); // tornando alla mappa può cambiare tutto
  nascosti.clear();
  aTerra.clear();
  nascosti.add('reale');
  document.body.classList.remove('sp-layer', 'sp-mappa', 'strati-aperti');
  scelta.insertBefore($('sp-campi-zona'), $('sp-cerchio'));
  pila.hidden = true;
  document.body.classList.remove('sp-aperta');
  scelta.hidden = false;
  $('sp-nav').hidden = true;
  rail.mostra('strati');
  sonda.ripristina();
  aggiornaZone();
}

// «Riduci» del riquadro legende: nella mappa principale lo collega js/app.js
$('legende-riduci').addEventListener('click', () => {
  const ridotta = $('legende-box').classList.toggle('ridotta');
  $('legende-riduci').setAttribute('aria-expanded', String(!ridotta));
  $('legende-riduci').textContent = t(ridotta ? 'app.legenda.apri' : 'html.legende.riduci');
});
// sul telefono il pannello dei layer è un foglio in basso (stili di app.css)
$('apri-strati').addEventListener('click', () => document.body.classList.add('strati-aperti'));
$('chiudi-strati').addEventListener('click', () => document.body.classList.remove('strati-aperti'));
apri.addEventListener('click', () => costruisci(false));

// Arrivo dal tasto «Strati 3D» della mappa: si riapplicano layer, filtri e zona e si propone l'area; la pila si apre
// con «Apri gli strati», dopo che l'utente ha scelto il territorio o il cerchio.
for (const a of [...document.querySelectorAll('.sp-torna'), menu.querySelector('[data-scheda="mappa"]')]) {
  a.href = conLink('mappa.html', location.search);
  a.addEventListener('click', () => segnaRitorno(sessione, arrivo?.ritorno));
}
// un modulo che non risponde (i suoi dati arrivano dalla rete) non tiene fermo l'arrivo
Promise.race([pronta, new Promise(ok => setTimeout(ok, 12000))]).then(async () => {
  const arrivato = passaggio || area.presente ? daApplicare(passaggio, statoLink) : null;
  // aperta direttamente o da un link: un ritorno rimasto da un giro precedente non vale più
  if (!passaggio && performance.getEntriesByType('navigation')[0]?.type !== 'reload') scartaRitorno(sessione);
  if (perso) segnala(t('spaccato.passaggioPerso'));
  if (!arrivato) {
    if (inArrivo) { segnala(t('app.link.invalido')); inArrivo = false; apri.disabled = inZone() ? !areaPronta() : !centro; }
    return;
  }
  // un layer esterno lento o irraggiungibile non blocca l'arrivo
  await Promise.race([esterni, new Promise(ok => setTimeout(ok, 8000))]);
  const chiesto = passaggio ? passaggio.raggio : area.raggio;
  territorio.value = (passaggio ? arrivato.z : area.raggio === null) ? 'zone' : 'cerchio';
  impostaTerritorio();
  const ignorati = applica(arrivato, document, map);
  if (ignorati.length) segnala(t(passaggio ? 'app.passaggio.ignorati' : 'app.link.ignorati', { elenco: ignorati.join(', ') }));
  if (!inZone()) {
    raggio = limitaRaggio(chiesto);
    cursore.value = String(raggio);
    scegliPunto(map.getCenter());
    map.fitBounds(riquadro(centro, raggio * 1.5), { duration: 0, padding: margini() });
    if (passaggio?.ampia) segnala(t('spaccato.vistaAmpia'));
  } else {
    for (const nome of passaggio ? [] : area.upl) if (gruppi.upl.some(u => u.nome === nome)) scelte.add(nome);
    aggiornaZone();
    inquadra(scelte.size ? gruppi.upl.filter(u => scelte.has(u.nome)) : zonaNeiFiltri());
  }
  inArrivo = false;
  apri.disabled = inZone() ? !areaPronta() : !centro;
});
// Condividi: la vista e i layer come sulla mappa, più l'area dello Spaccato
async function link() {
  const archivio = (() => { try { return window.localStorage; } catch { return null; } })();
  const { stato: vista, scartati } = raccogli(document, map, archivio);
  if (!inZone() && centro) { vista.c[0] = +centro.lng.toFixed(5); vista.c[1] = +centro.lat.toFixed(5); }
  const { testo, troncato } = await codifica(vista);
  const pagina = new URL(location.href);
  pagina.search = parametriArea({ zone: inZone(), raggio, upl: [...scelte] });
  return { link: costruisciLink(pagina.href, testo), troncato, scartati };
}
collegaMenuCondivisione($('btn-condividi'), link);

// nella pila il pannello «Layer» dell'app si riapre sopra: con «Aggiorna la pila» si fotografano i dischi nuovi
$('sp-modifica').addEventListener('click', () => {
  if (!scheda.hidden) scheda.querySelector('.scheda-x')?.click();
  document.body.classList.add('sp-layer');
});
$('sp-aggiorna').addEventListener('click', () => {
  if (inZone() && !areaPronta()) return apriFiltri(); // area svuotata: serve almeno una zona
  document.body.classList.remove('sp-layer', 'sp-mappa', 'strati-aperti');
  barra.chiudiCatalogo();
  ricostruisci();
});
$('sp-chiudi').addEventListener('click', chiudiSpaccato);
$('sp-esplodi').addEventListener('input', e => scena?.esplodi(Number(e.target.value)));
// Esc: prima chiude la scheda (lo fa lei), poi torna alla scelta del punto. In cattura, per leggere lo stato di prima.
// Esc nato in un campo, un pannello, il menu o «Condividi» è loro: la pila costa tempo da ricostruire
const escAltrove = e => !!document.querySelector('#condividi-menu:not([hidden])')
  || !!e.target.closest?.('input:not([type=range]), textarea, select, #chatbot-pannello, #geoimage-pannello, #tema-ui-pannello, #rndt-pannello, #app-header');
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || pila.hidden || escAltrove(e)) return;
  if (navigazione.chiudiGuida() || !scheda.hidden) return;
  if (document.body.classList.contains('sp-layer')) $('sp-aggiorna').click(); // Esc chiude il pannello «Layer», non la pila
  else chiudiSpaccato();
}, true);
document.addEventListener('scheda:chiusa', () => scena?.deseleziona());
