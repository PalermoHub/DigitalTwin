// Pagina «Spaccato 3D»: si sceglie un punto sulla foto aerea, poi gli strati dentro il cerchio si aprono in una pila
// 3D con gli elementi cliccabili. La mappa principale (mappa.html) non è coinvolta.
import { t } from './core/i18n.js';
import { CENTRO, LIMITI, STILE_AVVIO } from './core/config.js';
import { mostraCerchio } from './core/cerchio-raggio.js';
import { collegaScheda } from './core/scheda.js';
import { RAGGIO, limitaRaggio, riquadro, elementi, STRATI } from './spaccato/modello.js';
import { creaSonda, ripiegoFoto, FOTO } from './spaccato/sonda.js';
import { creaScena } from './spaccato/scena.js';

const $ = id => document.getElementById(id);
const scelta = $('sp-scelta'), pila = $('sp-pila'), elenco = $('sp-elenco'), apri = $('sp-apri'), stato = $('sp-stato');
const cursore = $('sp-raggio'), metri = $('sp-metri'), scheda = $('scheda');
const PREDEFINITI = new Set(['prg', 'vincoli', 'catasto', 'edificato']);

for (const s of STRATI) {
  const etichetta = document.createElement('label');
  const casella = Object.assign(document.createElement('input'), { type: 'checkbox', value: s.id, checked: PREDEFINITI.has(s.id) });
  etichetta.append(casella, ` ${t(s.nome)}`);
  $('sp-strati').append(etichetta);
}

// un punto lasciato nell'indirizzo da una scheda precedente riaprirebbe la scheda da sola
const url = new URL(location.href);
if (url.searchParams.has('scheda')) {
  url.searchParams.delete('scheda');
  url.searchParams.delete('tab');
  history.replaceState(null, '', url);
}

maplibregl.addProtocol('pmtiles', new pmtiles.Protocol().tile);
const map = new maplibregl.Map({
  container: 'mappa', style: STILE_AVVIO, center: CENTRO, zoom: 15, maxZoom: 19, maxBounds: LIMITI, hash: true,
  dragRotate: false, pitchWithRotate: false,
});
let centro = null;
let raggio = limitaRaggio(RAGGIO.iniziale);
cursore.value = String(raggio);
const disegnaCerchio = () => {
  metri.textContent = `${raggio} m`;
  if (centro && map.getLayer('base-foto')) mostraCerchio(map, centro, raggio);
};
map.on('load', () => {
  map.addSource('base-foto', FOTO);
  map.addLayer({ id: 'base-foto', type: 'raster', source: 'base-foto' });
  ripiegoFoto(map, 'base-foto');
  disegnaCerchio();
});
// il punto si sceglie con un clic e si sposta trascinando il segnaposto (o cliccando altrove)
const segnaposto = new maplibregl.Marker({ draggable: true, color: '#e6007e' });
function scegliPunto({ lng, lat }) {
  centro = { lng, lat };
  apri.disabled = false;
  disegnaCerchio();
}
// `addTo` solo al clic: rifarlo mentre si trascina stacca il segnaposto e ferma il gesto
map.on('click', e => {
  segnaposto.setLngLat(e.lngLat).addTo(map);
  scegliPunto(e.lngLat);
});
segnaposto.on('drag', () => scegliPunto(segnaposto.getLngLat()));
cursore.addEventListener('input', () => {
  raggio = limitaRaggio(cursore.value);
  disegnaCerchio();
  if (centro) map.fitBounds(riquadro(centro, raggio * 1.5), { duration: 200 });
});
disegnaCerchio();

// la sonda (moduli, catalogo, scheda) si prepara una volta sola, al primo spaccato
let sondaPronta = null;
const sonda = () => sondaPronta ??= creaSonda($('sp-sonda')).then(s => {
  collegaScheda(s.map, s.moduli, scheda);
  return s;
}).catch(e => { sondaPronta = null; throw e; });

let scena = null, richiesta = 0;

async function apriSpaccato() {
  const scelti = [...$('sp-strati').querySelectorAll('input:checked')].map(c => STRATI.find(s => s.id === c.value));
  apri.disabled = true;
  try {
    stato.textContent = t('spaccato.preparo', { nome: t('spaccato.foto') });
    const s = await sonda();
    await s.prepara(centro, raggio);
    const piani = [{ id: 'foto', canvas: await s.cattura(['base-foto']), elementi: [] }];
    const vuoti = [];
    for (const strato of scelti) {
      stato.textContent = t('spaccato.preparo', { nome: t(strato.nome) });
      const canvas = await s.cattura(strato.livelli);
      const lista = elementi(s.features(strato), { centro, raggio, chiave: strato.chiave });
      if (lista.length) piani.push({ id: strato.id, canvas, elementi: lista, mostraDati: strato.mostraDati, colore: strato.colore });
      else vuoti.push(strato);
    }
    pila.hidden = false;
    scelta.hidden = true;
    scena = await creaScena($('sp-tela'), {
      centro, raggio, piani,
      suClic: (lngLat, id) => { const mia = ++richiesta; s.clic(lngLat, id, () => mia === richiesta && !pila.hidden); },
    });
    riempiElenco(piani, vuoti);
    stato.textContent = '';
  } catch (errore) {
    console.error(errore);
    chiudiSpaccato();
    stato.textContent = t('spaccato.errore');
  } finally {
    apri.disabled = false;
  }
}

function riempiElenco(piani, vuoti) {
  elenco.replaceChildren();
  const voce = (testo, id) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: testo, disabled: !id });
    if (id) b.addEventListener('click', () => attiva(id));
    b.dataset.strato = id ?? '';
    elenco.append(b);
  };
  const attiva = id => {
    for (const b of elenco.children) b.setAttribute('aria-pressed', String(b.dataset.strato === id));
    scena.attiva(id);
  };
  for (const p of piani.slice(1).reverse()) {
    voce(`${t(STRATI.find(s => s.id === p.id).nome)} (${p.elementi.length})`, p.id);
  }
  voce(t('spaccato.foto'), null);
  for (const s of vuoti) voce(t('spaccato.vuoto', { nome: t(s.nome) }), null);
  if (piani[1]) attiva(piani[1].id);
}

function chiudiSpaccato() {
  richiesta++;
  scena?.distruggi();
  scena = null;
  if (!scheda.hidden) scheda.querySelector('.scheda-x')?.click(); // toglie anche il punto dall'indirizzo
  pila.hidden = true;
  scelta.hidden = false;
}

apri.addEventListener('click', apriSpaccato);
$('sp-chiudi').addEventListener('click', chiudiSpaccato);
$('sp-esplodi').addEventListener('input', e => scena?.esplodi(Number(e.target.value)));
// Esc: prima chiude la scheda (lo fa lei), poi torna alla scelta del punto. In cattura, per leggere lo stato di prima.
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pila.hidden && scheda.hidden) chiudiSpaccato(); }, true);
document.addEventListener('scheda:chiusa', () => scena?.deseleziona());
