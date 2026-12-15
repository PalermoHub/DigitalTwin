import { urlDati, pmt } from '../core/config.js';
import { registraTooltipStrati, campioneTooltip } from '../core/tooltip.js';
import { tutti } from '../core/scheda-util.js';
import { tl } from '../core/i18n.js';
import { apriPopupScheda } from './popup-traffico.js';
import { COLORI, COLORI_RICORRENZA, STATI, intero, oggi as oggiIso, statistiche } from './terre-bruciate-regole.js';
import { FONTE, MAPPA_DETTAGLIO, etichettaStato, modelloPopup, voceTerreBruciate } from './scheda-terre-bruciate.js';
import { graficiTerreBruciate } from './terre-bruciate-grafici.js';

// Particelle catastali di Palermo percorse dal fuoco e divieti dell'art. 10 della L. 353/2000 («Catasto delle terre bruciate»).
// I tile portano, per ogni particella, la fine del divieto di edificazione (`fine_edificazione`) e della destinazione d'uso (`fine_destinazione`) come AAAAMMGG:
// il colore si decide con la data di oggi nel browser, quindi i divieti scadono da soli senza rigenerare niente. Non è una certificazione (vedi FONTE).
// Dettaglio nella scheda di destra, anche a strato spento (strato «hit» trasparente, sempre presente); grafici nella legenda del layer.
const SRC = 'terre-bruciate';
const SL = 'particelle';
const VINCOLO = 'terre-bruciate-vincolo';
const VINCOLO_BORDO = 'terre-bruciate-vincolo-bordo';
const RICORRENZA = 'terre-bruciate-ricorrenza';
const HIT = 'terre-bruciate-hit';
const MINZOOM = 12;

let dati = null; // terre-bruciate.json, letto alla prima richiesta (clic o strato acceso), non all'avvio
let inCaricamento = null;
const carica = () => (inCaricamento ??= fetch(urlDati('terre-bruciate/terre-bruciate.json')).then(r => r.json()).then(d => { dati = d; return d; }).catch(e => { inCaricamento = null; throw e; }));
let rif = oggiIso();
let legenda = null;
const accesi = new Set(); // strati accesi: la legenda con i grafici resta visibile finché ce n'è uno

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = tl(testo);
  return e;
}

// Colore per stato: dalla data di oggi, `fine_edificazione`/`fine_destinazione` dentro ogni feature
export const coloreVincolo = adesso => ['case', ['>=', ['get', 'fine_edificazione'], adesso], COLORI.edificazione, ['>=', ['get', 'fine_destinazione'], adesso], COLORI.destinazione, COLORI.scaduto];
export const coloreRicorrenza = ['step', ['get', 'anni_incendio'], COLORI_RICORRENZA[0], 2, COLORI_RICORRENZA[1], 3, COLORI_RICORRENZA[2], 4, COLORI_RICORRENZA[3]];

function campione(colore) {
  const i = el('i', 'incendi-campione');
  i.style.background = colore; i.style.borderColor = colore; i.style.opacity = '.8';
  return i;
}

function voceLegenda(colore, testo) {
  const r = el('div', 'tb-voce'); r.append(campione(colore), el('span', null, testo)); return r;
}

function creaLegenda() {
  legenda = el('div', 'legenda legenda-monumenti legenda-uffici legenda-incendi lg-terre-bruciate');
  legenda.hidden = true;
  legenda.append(el('strong', null, 'Terre bruciate: divieti dell’art. 10, L. 353/2000'));
  for (const k of STATI) legenda.append(voceLegenda(COLORI[k], etichettaStato(k)));
  legenda.append(el('strong', 'tb-sub', 'Anni di incendio sulla stessa particella'));
  ['1 anno', '2 anni', '3 anni', '4 anni o più'].forEach((e, i) => legenda.append(voceLegenda(COLORI_RICORRENZA[i], e)));
  legenda.append(el('p', 'uffici-nota', 'Non è una certificazione: il vincolo va confermato con il catasto incendi approvato dal Comune.'));
  const a = el('a', 'uffici-nota', 'Mappa di dettaglio: Terre percorse dal fuoco');
  a.href = MAPPA_DETTAGLIO; a.target = '_blank'; a.rel = 'noopener';
  legenda.append(a);
  document.getElementById('legende').append(legenda);
}

function mostraLegenda(id, attivo) {
  attivo ? accesi.add(id) : accesi.delete(id);
  if (!legenda) return;
  legenda.hidden = !accesi.size;
  if (attivo) carica().then(riempiGrafici).catch(() => {});
}

function riempiGrafici() {
  if (!legenda || !dati || legenda.querySelector('.tb-grafici')) return;
  legenda.append(graficiTerreBruciate(statistiche(dati, rif), rif));
}

export default {
  id: 'terre-bruciate',
  titolo: 'Terre bruciate',
  argomento: { titolo: 'Terre bruciate', descrizione: 'Particelle catastali di Palermo percorse dal fuoco dal 2010 e divieti dell’art. 10 della L. 353/2000 (edificazione, destinazione d’uso), con grafici su stato, anni, scadenze e ripetizione degli incendi.' },
  gruppo: 'eventi',
  sezione: 'Terre bruciate',
  sezioniFisse: true,
  aggiungiSorgenti(map) {
    map.addSource(SRC, { type: 'vector', url: pmt('terre-bruciate/particelle.pmtiles'), promoteId: 'rif' });
  },
  aggiungiLayer(map) {
    const nascosto = { visibility: 'none' };
    map.addLayer({ id: VINCOLO, type: 'fill', source: SRC, 'source-layer': SL, minzoom: MINZOOM, layout: nascosto,
      paint: { 'fill-color': coloreVincolo(intero(rif)), 'fill-opacity': 0.55 } });
    map.addLayer({ id: VINCOLO_BORDO, type: 'line', source: SRC, 'source-layer': SL, minzoom: MINZOOM, layout: nascosto,
      paint: { 'line-color': coloreVincolo(intero(rif)), 'line-width': 0.8, 'line-opacity': 0.9 } });
    map.addLayer({ id: RICORRENZA, type: 'fill', source: SRC, 'source-layer': SL, minzoom: MINZOOM, layout: nascosto,
      paint: { 'fill-color': coloreRicorrenza, 'fill-opacity': 0.6, 'fill-outline-color': '#7f1d0f' } });
    // poligoni trasparenti sempre presenti: la scheda del luogo mostra la particella anche a strato spento
    map.addLayer({ id: HIT, type: 'fill', source: SRC, 'source-layer': SL, minzoom: MINZOOM, paint: { 'fill-opacity': 0 } });
    // il file (526 KB) si legge a mappa ferma, qualche secondo dopo l'avvio: non pesa sul caricamento iniziale
    map.once('idle', () => setTimeout(() => carica().then(riempiGrafici).catch(() => {}), 4000));
    let popup = null;
    map.on('click', e => {
      const visibili = [VINCOLO, RICORRENZA].filter(l => map.getLayoutProperty(l, 'visibility') === 'visible');
      if (!visibili.length || !dati) return;
      const f = map.queryRenderedFeatures(e.point, { layers: visibili })[0];
      if (!f) { popup?.remove(); return; }
      popup = apriPopupScheda(map, { precedente: popup, sezione: 'Terre bruciate', icona: 'incendio', colore: COLORI.edificazione, modello: modelloPopup(f.properties.rif, dati, rif), punto: e.point, lngLat: e.lngLat });
    });
    registraTooltipStrati(map, [{
      layers: [VINCOLO, RICORRENZA], icona: 'incendio', sezione: 'Terre bruciate', colore: () => COLORI.edificazione,
      campione: p => campioneTooltip('legenda-incendi', campione(coloreDi(p))), modello: p => (dati ? modelloPopup(p.rif, dati, rif) : { titolo: p.rif, righe: [] }),
    }]);
    for (const l of [VINCOLO, RICORRENZA]) {
      map.on('mouseenter', l, () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', l, () => { map.getCanvas().style.cursor = ''; });
    }
  },
  scheda: {
    layers: [HIT],
    voci: trovati => {
      if (!dati) return [];
      const visti = new Set();
      return tutti(trovati, HIT).map(f => f.properties.rif).filter(r => (visti.has(r) ? false : visti.add(r))).slice(0, 6)
        .map(r => voceTerreBruciate(r, dati, rif)).filter(Boolean);
    },
  },
  legendaPannello: '.lg-terre-bruciate', // legenda sotto lo strato nel pannello (core/legenda-pannello.js)
  strati: [
    { id: 'terre-bruciate', etichetta: 'Divieti sulle particelle bruciate (da zoom 12)', layers: [VINCOLO, VINCOLO_BORDO], attivo: false, suCambio: attivo => mostraLegenda('terre-bruciate', attivo) },
    { id: 'terre-bruciate-ricorrenza', etichetta: 'Particelle percorse più volte (da zoom 12)', layers: [RICORRENZA], attivo: false, suCambio: attivo => mostraLegenda('terre-bruciate-ricorrenza', attivo) },
  ],
  pannello: creaLegenda,
};
function coloreDi(p) {
  const adesso = intero(rif);
  return p.fine_edificazione >= adesso ? COLORI.edificazione : p.fine_destinazione >= adesso ? COLORI.destinazione : COLORI.scaduto;
}
