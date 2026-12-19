// Pagina «Spaccato 3D»: si sceglie un punto sulla foto aerea, poi gli strati dentro il cerchio si aprono in una pila
// 3D con gli elementi cliccabili. La mappa principale (mappa.html) non è coinvolta.
import { t } from './core/i18n.js';
import { CENTRO, LIMITI, STILE_AVVIO, impostaCatalogo } from './core/config.js';
import { caricaCatalogo } from './core/catalogo.js';
import { costruisciPannello } from './core/pannello.js';
import { creaDifferiti } from './core/differiti.js';
import { traduciModuli } from './core/traduci-moduli.js';
import { gruppiStrati, unisciTerreno, layerDaInterrogare } from './core/strati-3d-modello.js';
import { eBase, sopraLeBasi } from './layers/base.js';
import { mostraCerchio } from './core/cerchio-raggio.js';
import { collegaScheda } from './core/scheda.js';
import { RAGGIO, limitaRaggio, inMetri, riquadro, elementi, chiaveElemento, CON_DATI } from './spaccato/modello.js';
import { MODULI, DIFFERITI } from './spaccato/moduli.js';
import { creaSonda, ripiegoFoto, FOTO } from './spaccato/sonda.js';
import { creaScena } from './spaccato/scena.js';
import { creaTooltipPila } from './spaccato/tooltip.js';

const $ = id => document.getElementById(id);
const scelta = $('sp-scelta'), pila = $('sp-pila'), elenco = $('sp-elenco'), apri = $('sp-apri'), stato = $('sp-stato');
const cursore = $('sp-raggio'), metri = $('sp-metri'), scheda = $('scheda'), velo = $('sp-velo');
// un punto lasciato nell'indirizzo da una scheda precedente riaprirebbe la scheda da sola
const url = new URL(location.href);
if (url.searchParams.has('scheda')) {
  url.searchParams.delete('scheda');
  url.searchParams.delete('tab');
  history.replaceState(null, '', url);
}

maplibregl.addProtocol('pmtiles', new pmtiles.Protocol().tile);
const map = new maplibregl.Map({
  container: 'mappa', style: STILE_AVVIO, center: CENTRO, zoom: 15, maxZoom: 22, maxBounds: LIMITI, hash: true,
});
const sonda = creaSonda(map);
const tooltip = creaTooltipPila($('sp-tela'), map, MODULI);
traduciModuli(MODULI);
const differiti = creaDifferiti(map, {});
window.dt = {
  map, moduli: Object.fromEntries(MODULI.map(m => [m.id, m])), differitiPronti: false,
  differiti: () => window.dt.differitiPronti ? Promise.resolve() : differiti.tutti().then(() => { window.dt.differitiPronti = true; }),
  // scegliendo il punto, il clic sulla mappa non apre la scheda
  clicRiservato: () => pila.hidden,
};
let centro = null;
let raggio = limitaRaggio(RAGGIO.iniziale);
cursore.value = String(raggio);
const disegnaCerchio = () => {
  metri.textContent = `${raggio} m`;
  if (centro && map.getLayer('base-foto')) mostraCerchio(map, centro, raggio);
};
// la mappa si riempie come quella principale: stessi moduli, stesso catalogo, stesso pannello «Layer»
const pronta = new Promise(ok => map.once('load', ok)).then(async () => {
  const catalogo = await caricaCatalogo().catch(() => null);
  if (catalogo) impostaCatalogo(catalogo);
  for (const m of MODULI) { if (DIFFERITI.has(m.id)) differiti.aggiungi(m); else m.aggiungiSorgenti(map); }
  for (const m of MODULI) m.aggiungiLayer(map);
  costruisciPannello(map, MODULI, $('pannello'), $('barra-gruppi'));
  // la foto aerea sta sopra le basi e sotto tutti i dati; scegliendo un'altra base nel pannello si toglie
  map.addSource('base-foto', FOTO);
  map.addLayer({ id: 'base-foto', type: 'raster', source: 'base-foto' }, sopraLeBasi(map));
  ripiegoFoto(map, 'base-foto');
  collegaScheda(map, MODULI, scheda);
  scegliPunto(map.getCenter()); // si parte subito con il cerchio al centro della vista
  // come in app.js: i dati di alcuni moduli arrivano con `avvia`, quelli differiti alla prima interazione
  const primaInterazione = new AbortController();
  for (const evento of ['pointerdown', 'wheel', 'keydown', 'touchstart']) {
    window.addEventListener(evento, () => { primaInterazione.abort(); window.dt.differiti(); }, { capture: true, passive: true, signal: primaInterazione.signal });
  }
  const esiti = await Promise.allSettled(MODULI.filter(m => m.avvia && !DIFFERITI.has(m.id)).map(m => m.avvia(map)));
  for (const e of esiti) if (e.status === 'rejected') console.warn(e.reason);
});
document.addEventListener('change', e => {
  if (e.target.matches?.('input[name="base"]')) map.setLayoutProperty('base-foto', 'visibility', 'none');
});

// Il punto è la crocetta al centro del cerchio: si sposta afferrando il cerchio in un punto qualsiasi (fuori si sposta
// la mappa) oppure con un clic. La crocetta si vede soltanto: non intercetta il puntatore.
const crocetta = Object.assign(document.createElement('div'), { className: 'sp-crocetta' });
const segno = new maplibregl.Marker({ element: crocetta });
function scegliPunto({ lng, lat }) {
  centro = { lng, lat };
  apri.disabled = false;
  segno.setLngLat(centro).addTo(map);
  map.off('click', segno._onMapClick); // con i clic generati dal codice andrebbe in errore (vedi core/scheda.js)
  disegnaCerchio();
}
const nelCerchio = p => centro && Math.hypot(...inMetri([p.lng, p.lat], centro)) <= raggio;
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
map.on('click', e => { if (pila.hidden) scegliPunto(e.lngLat); });
cursore.addEventListener('input', () => {
  raggio = limitaRaggio(cursore.value);
  disegnaCerchio();
  if (centro) map.fitBounds(riquadro(centro, raggio * 1.5), { duration: 200 });
});
disegnaCerchio();

let scena = null, richiesta = 0;

// gli strati accesi nel pannello, nell'ordine di disegno della mappa (il primo sta sotto)
function strati() {
  const tutti = MODULI.flatMap(m => m.strati);
  const acceso = id => !!document.getElementById(`strato-${id}`)?.checked;
  return unisciTerreno(gruppiStrati(map.getStyle().layers, tutti, acceso, eBase)).filter(g => !g.altri);
}
function nomeStrato(g) {
  if (g.base) return t('spaccato.foto');
  if (g.terreno) return t('strati3d.terreno');
  const testo = document.getElementById(`strato-${g.id}`)?.closest('label')?.textContent || g.etichetta || g.id;
  return testo.replace(/\s*\([^)]*zoom[^)]*\)/i, '').replace(/\s+/g, ' ').trim();
}

async function apriSpaccato() {
  apri.disabled = true;
  await pronta;
  const gruppi = strati();
  const scelti = gruppi.filter(g => !g.base);
  if (!scelti.length) {
    stato.textContent = t('spaccato.nessuno');
    apri.disabled = false;
    return;
  }
  try {
    velo.hidden = false;
    const avanzamento = nome => { velo.textContent = t('spaccato.preparo', { nome }); };
    avanzamento(t('spaccato.foto'));
    await window.dt.differiti();
    await sonda.prepara(centro, raggio);
    const piani = [{ id: 'foto', nome: t('spaccato.foto'), canvas: await sonda.cattura(gruppi.find(g => g.base)?.layers ?? []), elementi: [] }];
    for (const g of scelti) {
      const nome = nomeStrato(g);
      avanzamento(nome);
      // i layer estrusi non si fotografano (dall'alto sarebbero piatti): diventano volumi nella scena
      const estrusi = g.layers.filter(id => map.getLayer(id)?.type === 'fill-extrusion');
      const canvas = await sonda.cattura(g.layers.filter(id => !estrusi.includes(id)), layerDaInterrogare(g));
      // senza geometrie (raster, mappe storiche) lo strato resta un'immagine: il disco c'è, ma non si clicca
      const dati = estrusi.length ? await sonda.volumi(estrusi) : sonda.features(g);
      const lista = elementi(dati ?? [], { centro, raggio, chiave: chiaveElemento });
      piani.push({ id: g.id, nome, canvas, livelli: [...new Set([...g.layers, ...layerDaInterrogare(g)])], soloImmagine: !dati, elementi: lista, mostraDati: g.id in CON_DATI, ...CON_DATI[g.id] });
    }
    piani.push({ id: 'reale', nome: t('spaccato.reale'), reale: true, elementi: [] });
    pila.hidden = false;
    scelta.hidden = true;
    document.body.classList.add('sp-aperta');
    scena = await creaScena($('sp-tela'), {
      centro, raggio, piani,
      suPunta: (elemento, id, lngLat, punto) => tooltip.punta(elemento, piani.find(p => p.id === id)?.livelli ?? [], lngLat, punto),
      suClic: (lngLat, id) => { const mia = ++richiesta; sonda.clic(lngLat, id, () => mia === richiesta && !pila.hidden); },
    });
    riempiElenco(piani);
    stato.textContent = '';
  } catch (errore) {
    console.error(errore);
    chiudiSpaccato();
    stato.textContent = t('spaccato.errore');
  } finally {
    velo.hidden = true;
    apri.disabled = false;
  }
}

const OCCHIO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
const bottone = (testo, classe, suClic) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: testo, className: classe });
  b.addEventListener('click', suClic);
  return b;
};

// Ogni strato ha il nome (lo rende cliccabile nella pila) e l'occhio (lo mostra o lo nasconde)
function riempiElenco(piani) {
  elenco.replaceChildren();
  const ordine = [...piani].reverse();
  const righe = new Map(), nascosti = new Set();
  let attivo = null;
  const attiva = id => {
    attivo = id;
    for (const [altro, r] of righe) r.nome.setAttribute('aria-pressed', String(altro === id));
    scena.attiva(id);
  };
  const mostra = (id, si) => {
    const { riga, nome, occhio } = righe.get(id);
    nascosti[si ? 'delete' : 'add'](id);
    riga.classList.toggle('sp-nascosto', !si);
    occhio.innerHTML = `${OCCHIO}${si ? '' : '<path d="M4 4l16 16"/>'}</svg>`;
    occhio.title = t(si ? 'spaccato.nascondi' : 'spaccato.mostra', { nome: nome.dataset.nome });
    occhio.setAttribute('aria-label', occhio.title);
    scena.visibile(id, si);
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
  for (const p of ordine) {
    const cliccabile = p.elementi.length > 0;
    const testo = p.id === 'foto' || p.reale ? p.nome : cliccabile ? `${p.nome} (${p.elementi.length})` : t(p.soloImmagine ? 'spaccato.immagine' : 'spaccato.vuoto', { nome: p.nome });
    const riga = Object.assign(document.createElement('div'), { className: 'sp-riga' });
    const nome = bottone(testo, 'sp-nome', () => { mostra(p.id, true); attiva(p.id); });
    nome.disabled = p.id === 'foto' || p.reale;
    Object.assign(nome.dataset, { strato: p.id, nome: p.nome });
    const occhio = bottone('', 'sp-occhio', () => { mostra(p.id, nascosti.has(p.id)); riassegna(); });
    righe.set(p.id, { riga, nome, occhio });
    riga.append(nome, occhio);
    elenco.append(riga);
    mostra(p.id, !p.reale);
  }
  riassegna();
}

function chiudiSpaccato() {
  richiesta++;
  tooltip.nascondi();
  scena?.distruggi();
  scena = null;
  if (!scheda.hidden) scheda.querySelector('.scheda-x')?.click(); // toglie anche il punto dall'indirizzo
  pila.hidden = true;
  document.body.classList.remove('sp-aperta');
  scelta.hidden = false;
  sonda.ripristina();
}

// sul telefono il pannello dei layer è un foglio in basso (stili di app.css)
$('apri-strati').addEventListener('click', () => document.body.classList.add('strati-aperti'));
$('chiudi-strati').addEventListener('click', () => document.body.classList.remove('strati-aperti'));
apri.addEventListener('click', apriSpaccato);
$('sp-chiudi').addEventListener('click', chiudiSpaccato);
$('sp-esplodi').addEventListener('input', e => scena?.esplodi(Number(e.target.value)));
// Esc: prima chiude la scheda (lo fa lei), poi torna alla scelta del punto. In cattura, per leggere lo stato di prima.
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pila.hidden && scheda.hidden) chiudiSpaccato(); }, true);
document.addEventListener('scheda:chiusa', () => scena?.deseleziona());
