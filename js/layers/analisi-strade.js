import { urlDati } from '../core/config.js';
import { registraTooltipStrati } from '../core/tooltip.js';
import { primo } from '../core/scheda-util.js';
import { tl } from '../core/i18n.js';
import { voceVia, TIPI } from './scheda-analisi-strade.js';
import { profiloDom, leggiProfilo } from './strade/profilo-dom.js';
import { COLORI_LIVELLO } from './strade/accessibilita.js';
import { aggiungiSorgentiIsocrone, aggiungiLayerIsocrone, creaLegendaIsocrone, suCambioIsocrone } from './strade-isocrone.js';
import { aggiungiSorgentiRaggio, aggiungiLayerRaggio, creaLegendaRaggio, suCambioRaggio } from './strade-raggio.js';
import { aggiungiLayerIsoviste, suCambioIsoviste, creaLegendaIsoviste, vistaDom } from './strade-isoviste.js';
import { aggiungiSorgentiPercorso, aggiungiLayerPercorso, creaLegendaPercorso, suCambioPercorso } from './strade-percorso.js';
import { coloreIncidenti, COLORI_INCIDENTI, NOMI_INCIDENTI, graficiIncidenti } from './strade-incidenti.js';
import { EVENTO, combina, condizione } from '../core/filtro-zona-punti.js';

// «Salite e discese di Palermo» (PalermoHub/analisi_strade) dentro il Digital Twin: strade e sentieri colorati per pendenza,
// accessibilità universale, sensi di marcia e aree pedonali. I tracciati si leggono a mappa ferma, qualche secondo dopo l'avvio;
// la scheda (tab «Analisi strade») funziona anche a strato spento grazie allo strato «hit» trasparente.
const SRC = 'analisi-strade';
const SRC_SENSI = 'analisi-strade-sensi';
const SRC_PED = 'analisi-strade-pedonali';
const PEND = 'strade-pendenza';
const SENTIERI = 'strade-sentieri';
const ACC = 'strade-accessibilita';
const SENSI = 'strade-sensi';
const SENSI_FRECCE = 'strade-sensi-frecce';
const PED = 'strade-pedonali';
const PED_LINEA = 'strade-pedonali-linea';
const HIT = 'strade-hit';
const INC = 'strade-incidenti';
// con uno qualsiasi degli strati del sottogruppo acceso, il clic su una via apre il tab «Analisi strade» della scheda
const STRATI_TAB = [PEND, SENTIERI, ACC, INC, 'strade-iso-rete', 'strade-rag-linea', 'strade-perc-linea', 'isv-linea', SENSI, PED];

export const COLORI_PENDENZA = { agevole: '#2a9d8f', impegnativa: '#e9c46a', difficile: '#e76f51', 'non accessibile': '#9d0208', nd: '#9aa0ad' };
export const CLASSI_PENDENZA = [['agevole', 'fino al 5%'], ['impegnativa', '5–8%'], ['difficile', '8–12%'], ['non accessibile', 'oltre il 12%']];
const COLORE_SENSI = '#3b5bdb';
const vuoto = { type: 'FeatureCollection', features: [] };

// freccia bianca con bordo blu, come nell'app originale: ruota lungo la linea nel verso di marcia
function disegnoFreccia() {
  const lato = 40, c = document.createElement('canvas');
  c.width = lato; c.height = lato;
  const x = c.getContext('2d');
  [[5, 15], [20, 15], [20, 8], [36, 20], [20, 32], [20, 25], [5, 25]].forEach(([a, b], n) => (n ? x.lineTo(a, b) : x.moveTo(a, b)));
  x.closePath();
  x.lineJoin = 'round'; x.lineWidth = 3.5; x.strokeStyle = COLORE_SENSI; x.stroke();
  x.fillStyle = '#fff'; x.fill();
  return x.getImageData(0, 0, lato, lato);
}

let dati = null; // { vie: Map id -> via, acc, inc }
let inCaricamento = null;
const leggi = rel => fetch(urlDati(`analisi-strade/${rel}`)).then(r => r.json());
function carica(map) {
  inCaricamento ??= Promise.all([leggi('vie.json'), leggi('accessibilita.json').catch(() => null), leggi('incidenti.json').catch(() => null), leggi('rete.geojson'),
    leggi('sensi.geojson').catch(() => vuoto), leggi('aree_pedonali.geojson').catch(() => vuoto)]).then(([vie, acc, inc, rete, sensi, ped]) => {
    dati = { vie: new Map(vie.map(v => [v.id, v])), acc: acc?.vie ?? null, inc, geom: new Map(rete.features.map(f => [f.properties.id, f.geometry])), np: new Map(rete.features.map(f => [f.properties.id, f.properties.np])) };
    for (const f of rete.features) { f.properties.liv = dati.acc?.[f.properties.id]?.l ?? 'nd'; f.properties.inc = inc?.vie?.[f.properties.id]?.n ?? 0; } // accessibilità e incidenti sul tracciato, per colorarlo
    sensi.features.forEach((f, i) => { f.properties = { ...(f.properties ?? {}), id: `s${i}` }; });
    map.getSource(SRC)?.setData(rete);
    map.getSource(SRC_SENSI)?.setData(sensi);
    map.getSource(SRC_PED)?.setData(ped);
    return dati;
  }).catch(e => { inCaricamento = null; throw e; });
  return inCaricamento;
}

const colorePendenza = ['match', ['get', 'classe'], 'agevole', COLORI_PENDENZA.agevole, 'impegnativa', COLORI_PENDENZA.impegnativa, 'difficile', COLORI_PENDENZA.difficile, 'non accessibile', COLORI_PENDENZA['non accessibile'], COLORI_PENDENZA.nd];
const coloreAcc = ['match', ['get', 'liv'], ...Object.entries(COLORI_LIVELLO).flat(), COLORI_PENDENZA.nd];
const larghezza = ['interpolate', ['linear'], ['zoom'], 10, 0.6, 14, 1.8, 18, 5];

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = tl(testo);
  return e;
}

// Una via per le isoviste: le parti che formano il profilo (le altre sono solo disegnate) e i pezzi di distanza del suo file.
async function viaIsoviste(id) {
  const g = dati?.geom.get(id);
  if (!g) return null;
  const parti = g.type === 'LineString' ? [g.coordinates] : g.coordinates, v = dati.vie.get(id);
  const p = await leggiProfilo(id).catch(() => null);
  return { id, nome: v?.nome || tl('Strada senza nome'), parti: parti.slice(0, dati.np.get(id) ?? parti.length), pezzi: p?.pezzi ?? null, profilo: p };
}
// Le vie cliccabili sotto il punto trascinato (riquadro di 24 px), con la geometria intera.
const vieSotto = (map, { x, y }) => [...new Set(map.queryRenderedFeatures([[x - 12, y - 12], [x + 12, y + 12]], { layers: [HIT] }).map(f => f.properties.id))]
  .filter(id => dati?.geom.has(id)).map(id => { const g = dati.geom.get(id); return { id, parti: g.type === 'LineString' ? [g.coordinates] : g.coordinates }; });

function voce(id) {
  const v = dati?.vie.get(id);
  if (!v) return null;
  return voceVia(v, { acc: dati.acc?.[id], inc: dati.inc, dinamico: () => { const r = document.createElement('div'); r.append(profiloDom(id), vistaDom()); return r; } });
}

// Il filtro di zona si somma ai filtri propri di ogni strato (categoria dei tracciati, sensi, aree pedonali).
function applicaFiltri(map) {
  const rete = condizione('strade-rete');
  const sensi = condizione('strade-sensi');
  const ped = condizione('strade-pedonali');
  if (map.getLayer(PEND)) map.setFilter(PEND, combina(['==', ['get', 'categoria'], 'strada'], rete));
  if (map.getLayer(SENTIERI)) map.setFilter(SENTIERI, combina(['==', ['get', 'categoria'], 'sentiero'], rete));
  if (map.getLayer(ACC)) map.setFilter(ACC, rete);
  if (map.getLayer(INC)) map.setFilter(INC, combina(['==', ['get', 'categoria'], 'strada'], rete));
  if (map.getLayer(HIT)) map.setFilter(HIT, rete);
  for (const id of [SENSI, SENSI_FRECCE]) if (map.getLayer(id)) map.setFilter(id, sensi);
  for (const id of [PED, PED_LINEA]) if (map.getLayer(id)) map.setFilter(id, ped);
}

function creaLegenda() {
  const legenda = el('div', 'legenda lg-strade');
  legenda.hidden = true;
  legenda.append(el('strong', null, 'Pendenza media della via'));
  for (const [k, testo] of CLASSI_PENDENZA) {
    const r = el('div', 'tb-voce'), i = el('i', 'incendi-campione');
    i.style.background = COLORI_PENDENZA[k]; i.style.borderColor = COLORI_PENDENZA[k];
    r.append(i, el('span', null, `${k[0].toUpperCase()}${k.slice(1)} (${testo})`)); legenda.append(r);
  }
  legenda.append(el('p', 'uffici-nota', 'Soglie del DM 236/1989, DM 557/1999 e DM 6792/2001. Quote del DTM 5 m: stime, non una verifica di conformità.'));
  document.getElementById('legende').append(legenda);
  return legenda;
}

function vaiA(id) {
  const g = dati?.geom.get(id);
  if (!g || !mappa) return;
  const pts = (g.type === 'LineString' ? [g.coordinates] : g.coordinates).flat();
  mappa.fitBounds([[Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1]))], [Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))]], { padding: 80, maxZoom: 17 });
}

function creaLegendaIncidenti() {
  const l = el('div', 'legenda lg-sg lg-strade-inc');
  l.hidden = true;
  l.append(el('strong', null, 'Incidenti stradali 2015–2023 per via'));
  NOMI_INCIDENTI.forEach((n, k) => {
    const r = el('div', 'tb-voce'), i = el('i', 'incendi-campione');
    i.style.background = COLORI_INCIDENTI[k]; i.style.borderColor = COLORI_INCIDENTI[k]; r.append(i, el('span', null, n)); l.append(r);
  });
  l.append(el('p', 'uffici-nota', 'Incidenti rilevati dalla Polizia Municipale, agganciati alla via più vicina: in mappa non compare nessun incidente singolo. Sulle strade principali il traffico è molto maggiore: i confronti vanno fatti dentro lo stesso tipo di strada.'));
  document.getElementById('legende').append(l);
  return l;
}
function riempiIncidenti() {
  if (!legendaInc || !dati?.inc || legendaInc.querySelector('.tb-grafici')) return;
  legendaInc.append(graficiIncidenti(dati.inc, vaiA));
}

let legenda = null;
let mappa = null;
const accesi = new Set();
// accendere uno strato legge subito i dati (la mappa può restare «in caricamento» e non diventare mai ferma)
let legendaInc = null;
const mostra = (id, on) => { on ? accesi.add(id) : accesi.delete(id); if (legenda) legenda.hidden = !(accesi.has('p') || accesi.has('a')); if (legendaInc) { legendaInc.hidden = !accesi.has('i'); if (on && id === 'i') carica(mappa).then(riempiIncidenti).catch(() => {}); } if (on && mappa) carica(mappa).catch(() => {}); };

export default {
  id: 'analisi-strade',
  titolo: 'Analisi strade',
  argomento: { titolo: 'Analisi strade', descrizione: 'Strade e sentieri di Palermo con profilo altimetrico, pendenza, accessibilità universale, sensi di marcia, aree pedonali e incidenti, dal progetto «Salite e discese di Palermo».' },
  gruppo: 'territorio',
  sezione: 'Analisi strade',
  sezioniFisse: true,
  aggiungiSorgenti(map) {
    map.addSource(SRC, { type: 'geojson', data: vuoto, promoteId: 'id' });
    map.addSource(SRC_SENSI, { type: 'geojson', data: vuoto });
    map.addSource(SRC_PED, { type: 'geojson', data: vuoto });
    aggiungiSorgentiIsocrone(map);
    aggiungiSorgentiRaggio(map);
    aggiungiSorgentiPercorso(map);
  },
  aggiungiLayer(map) {
    mappa = map;
    const nascosto = { visibility: 'none' };
    if (!map.hasImage('strade-freccia')) map.addImage('strade-freccia', disegnoFreccia(), { pixelRatio: 2 });
    map.addLayer({ id: PED, type: 'fill', source: SRC_PED, layout: nascosto, paint: { 'fill-color': '#d9a441', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0.35, 17, 0.5] } });
    map.addLayer({ id: PED_LINEA, type: 'line', source: SRC_PED, layout: nascosto, paint: { 'line-color': '#a8741a', 'line-width': 1, 'line-opacity': 0.8 } });
    map.addLayer({ id: PEND, type: 'line', source: SRC, minzoom: 10, filter: ['==', ['get', 'categoria'], 'strada'], layout: nascosto, paint: { 'line-color': colorePendenza, 'line-width': larghezza, 'line-opacity': 0.85 } });
    map.addLayer({ id: SENTIERI, type: 'line', source: SRC, minzoom: 10, filter: ['==', ['get', 'categoria'], 'sentiero'], layout: nascosto,
      paint: { 'line-color': colorePendenza, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.2, 14, 2.4, 18, 5], 'line-dasharray': [2, 1.5], 'line-opacity': 0.95 } });
    map.addLayer({ id: ACC, type: 'line', source: SRC, minzoom: 10, layout: nascosto, paint: { 'line-color': coloreAcc, 'line-width': larghezza, 'line-opacity': 0.9 } });
    map.addLayer({ id: INC, type: 'line', source: SRC, minzoom: 10, filter: ['==', ['get', 'categoria'], 'strada'], layout: nascosto, paint: { 'line-color': coloreIncidenti, 'line-width': larghezza, 'line-opacity': 0.9 } });
    aggiungiLayerIsocrone(map);
    aggiungiLayerRaggio(map);
    aggiungiLayerPercorso(map);
    map.addLayer({ id: SENSI, type: 'line', source: SRC_SENSI, minzoom: 12, layout: { ...nascosto, 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': COLORE_SENSI, 'line-opacity': 0.9, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.6, 17, 1.8] } });
    map.addLayer({ id: SENSI_FRECCE, type: 'symbol', source: SRC_SENSI, minzoom: 15, layout: { ...nascosto, 'symbol-placement': 'line', 'symbol-spacing': 70, 'icon-image': 'strade-freccia', 'icon-rotation-alignment': 'map',
        'icon-size': ['interpolate', ['linear'], ['zoom'], 15, 0.38, 18, 0.62], 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
    // strato di interrogazione sempre presente: la scheda compare anche a strato spento
    map.addLayer({ id: HIT, type: 'line', source: SRC, minzoom: 12, paint: { 'line-width': 14, 'line-opacity': 0 } });
    applicaFiltri(map);
    document.addEventListener(EVENTO, () => applicaFiltri(map));
    aggiungiLayerIsoviste(map, { hit: HIT, via: viaIsoviste, sotto: punto => vieSotto(map, punto) });
    setTimeout(() => carica(map).catch(() => {}), 5000); // qualche secondo dopo l'avvio: la mappa può restare «in caricamento» e non diventare mai ferma
    map.once('click', () => carica(map).catch(() => {})); // il primo clic: la scheda ha bisogno dei dati
    registraTooltipStrati(map, [{
      layers: [PEND, SENTIERI, ACC], icona: 'strada', sezione: 'Analisi strade', colore: () => COLORI_PENDENZA.difficile,
      campione: () => null,
      modello: p => { const v = dati?.vie.get(p.id); return { titolo: v?.nome || tl(p.categoria === 'sentiero' ? 'Sentiero' : 'Strada'), sottotitolo: v ? `${tl(TIPI[v.tipo] ?? v.tipo)} · ${v.classe}` : p.classe, righe: [] }; },
    }]);
  },
  scheda: {
    layers: [HIT],
    tabAlClic: map => (STRATI_TAB.some(l => map.getLayer(l) && map.getLayoutProperty(l, 'visibility') === 'visible') ? 'strade' : null),
    voci: trovati => {
      if (!dati) return [];
      const f = primo(trovati, HIT);
      const v = f && voce(f.properties.id);
      return v ? [v] : [];
    },
  },
  legendaPannello: '.lg-strade',
  strati: [
    { id: 'strade-pendenza', etichetta: 'Strade e sentieri per pendenza (da zoom 10)', layers: [PEND, SENTIERI], attivo: false, suCambio: on => mostra('p', on) },
    { id: 'strade-accessibilita', etichetta: 'Accessibilità universale delle vie', layers: [ACC], attivo: false, suCambio: on => mostra('a', on) },
    { id: 'strade-incidenti', etichetta: 'Incidenti per via 2015–2023 (da zoom 10)', layers: [INC], attivo: false, legendaPannello: '.lg-strade-inc', suCambio: on => mostra('i', on) },
    { id: 'strade-isocrone', etichetta: 'Isocrone: minuti dal servizio più vicino (da zoom 10)', layers: ['strade-iso-rete', 'strade-iso-perso', 'strade-iso-servizi', 'strade-iso-servizi-et'], attivo: false, legendaPannello: '.lg-strade-iso', suCambio: suCambioIsocrone },
    { id: 'strade-raggio', etichetta: 'Dove arrivo: strade raggiungibili entro un tempo', layers: ['strade-rag-bordo', 'strade-rag-linea'], attivo: false, legendaPannello: '.lg-strade-rag', suCambio: suCambioRaggio },
    { id: 'strade-percorso', etichetta: 'Percorso: il tragitto più rapido tra due punti', layers: ['strade-perc-bordo', 'strade-perc-linea', 'strade-perc-sonda'], attivo: false, legendaPannello: '.lg-strade-perc', suCambio: suCambioPercorso },
    { id: 'strade-isoviste', etichetta: 'Isoviste: che cosa si vede lungo la via', layers: ['isv-linea'], attivo: false, legendaPannello: '.lg-strade-isv', suCambio: suCambioIsoviste },
    { id: 'strade-sensi', etichetta: 'Sensi di marcia (da zoom 12)', layers: [SENSI, SENSI_FRECCE], attivo: false, suCambio: on => mostra('s', on) },
    { id: 'strade-pedonali', etichetta: 'Aree pedonali', layers: [PED, PED_LINEA], attivo: false, suCambio: on => mostra('e', on) },
  ],
  pannello: () => { legenda = creaLegenda(); legendaInc = creaLegendaIncidenti(); creaLegendaIsocrone(); creaLegendaRaggio(); creaLegendaPercorso(); creaLegendaIsoviste(); },
};
