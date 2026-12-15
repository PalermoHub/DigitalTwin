import { urlDati } from '../core/config.js';
import { localeIntl, tl } from '../core/i18n.js';
import { titoloConInfo } from '../core/info-grafico.js';
import { registraTooltipStrati } from '../core/tooltip.js';
import { COLORI_CLASSE, COLORE_PERSO, COLORI_SERVIZIO, FORME, clipPath, disegnaIcona, tratti, servizi, stile } from './strade/isocrone-mappa.js';
import { righe, perMezzo } from './strade/isocrone.js';
import { graficoColonne } from './terre-bruciate-grafici.js';

// «A piedi (e in carrozzina, bici, e-bike) dal servizio più vicino»: la rete colorata per minuti di viaggio da fermate, scuole, pronto soccorso,
// uffici comunali e monumenti, a piano o con la pendenza (formula di Tobler), e la classifica dei quartieri per quota di residenti che la pendenza porta fuori soglia.
export const SRC_RETE = 'strade-iso-rete';
export const SRC_SERV = 'strade-iso-servizi';
export const L_RETE = 'strade-iso-rete';
export const L_PERSO = 'strade-iso-perso';
export const L_SERV = 'strade-iso-servizi';
export const L_SERV_ET = 'strade-iso-servizi-et';
const vuoto = { type: 'FeatureCollection', features: [] };
const CATEGORIE = [['fermata', 'Fermate'], ['scuola', 'Scuole e asili'], ['ps', 'Pronto soccorso'], ['uffici', 'Uffici comunali'], ['monumenti', 'Monumenti']];
const MEZZI = [['piedi', 'A piedi'], ['carrozzina', 'In carrozzina'], ['bici', 'In bici'], ['ebike', 'In e-bike']];
const VISTE = [['p', 'A piano'], ['c', 'Con la pendenza'], ['x', 'Solo ciò che si perde']];
const SOGLIE = [[5, 5], [10, 10], [15, 15]];

const s = { mezzo: 'piedi', cat: 'fermata', vista: 'c', soglia: 10, gruppo: 'tot' };
let dati = null, lettura = null, legenda = null, mappa = null, corpo = null, chiave = null;

const leggi = rel => fetch(urlDati(`analisi-strade/${rel}`)).then(r => r.json());
const carica = () => (lettura ??= Promise.all([leggi('isocrone_rete.json'), leggi('isocrone_servizi.json'), leggi('isocrone.json')])
  .then(([rete, srv, iso]) => (dati = { rete, srv, iso })).catch(e => { lettura = null; throw e; }));

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = tl(testo);
  return e;
}

function scelta(etichetta, voci, chiaveS) {
  const l = el('label', 'sg-campo'); l.append(el('span', null, etichetta));
  const sel = el('select', 'sg-scelta');
  for (const [id, nome] of voci) { const o = el('option', null, typeof nome === 'number' ? `${nome} min` : nome); o.value = String(id); o.selected = String(s[chiaveS]) === String(id); sel.append(o); }
  sel.addEventListener('change', () => { s[chiaveS] = typeof voci[0][0] === 'number' ? +sel.value : sel.value; applica(); });
  l.append(sel); return l;
}

// colori della rete e forme dei servizi, sempre in legenda
function chiavi() {
  const d = el('div', 'sg-chiavi');
  if (s.vista === 'x') {
    for (const [c, t] of [[COLORE_PERSO, `Persi: dentro ${s.soglia} minuti a piano, fuori con la pendenza`], ['#cfd3da', 'Gli altri tratti']]) {
      const r = el('div', 'tb-voce'), i = el('i', 'incendi-campione'); i.style.background = c; r.append(i, el('span', null, t)); d.append(r);
    }
  } else {
    ['entro 5 minuti', 'entro 10 minuti', 'entro 15 minuti', 'oltre 15 minuti', ...(s.mezzo !== 'piedi' ? ['non percorribile'] : [])].forEach((t, k) => {
      const r = el('div', 'tb-voce'), i = el('i', 'incendi-campione'); i.style.background = COLORI_CLASSE[k]; r.append(i, el('span', null, t)); d.append(r);
    });
  }
  const f = el('div', 'sg-forme');
  for (const [cat, nome] of CATEGORIE) {
    const i = el('i', 'sg-forma'); i.style.background = COLORI_SERVIZIO[cat]; const c = clipPath(FORME[cat]); if (c) i.style.clipPath = c;
    const r = el('span', 'sg-forma-voce'); r.append(i, nome); f.append(r);
  }
  d.append(f); return d;
}

// classifica dei quartieri: quota di residenti che la pendenza porta fuori dalla soglia
function classifica() {
  if (!dati) return el('p', 'uffici-nota', 'Carico i dati…');
  const dm = perMezzo(dati.iso, s.mezzo), lista = righe(dm, 'quart', { cat: s.cat, gruppo: s.gruppo, soglia: s.soglia, criterio: 'quota' }).filter(r => r.affidabile).slice(0, 8);
  const pt = x => `${Math.round(x * 100)}%`;
  const g = graficoColonne('strade-iso-quartieri', lista.map(r => ({ etichetta: String(r.nome).slice(0, 4), valore: r.perdita * 100, breve: pt(r.perdita), testo: tl(r.etichetta) })),
    { colore: COLORE_PERSO, nota: tl('Quota di residenti che la pendenza porta fuori dai tempi scelti (a piano dentro, con la pendenza fuori): i primi otto quartieri. Passa sulle colonne per i dettagli.') });
  const elenco = el('ol', 'sg-vie');
  for (const r of lista) { const li = el('li', null); li.textContent = `${r.nome}: ${tl(r.etichetta)}`; elenco.append(li); }
  const box = el('div'); box.append(g, elenco); return box;
}

function disegnaLegenda() {
  if (!legenda) return;
  corpo.replaceChildren(
    scelta('Servizio', CATEGORIE, 'cat'), scelta('Mezzo', MEZZI, 'mezzo'), scelta('Vista', VISTE, 'vista'), scelta('Tempo', SOGLIE, 'soglia'),
    chiavi(), titoloConInfo('h4', 'col-graf-titolo', tl('Quartieri più penalizzati dalla pendenza'), 'strade-iso-quartieri'), classifica());
}

// aggiorna la mappa e la legenda: cambiando mezzo o servizio cambiano le classi dei tratti
function applica() {
  if (!mappa || !dati) { disegnaLegenda(); return; }
  if (!serviziPronti) { mappa.getSource(SRC_SERV).setData(servizi(dati.srv)); serviziPronti = true; } // i servizi non dipendono da mezzo e scelta
  const k = `${s.mezzo}/${s.cat}`;
  if (chiave !== k) { mappa.getSource(SRC_RETE).setData(tratti(dati.rete, s.cat, s.mezzo)); chiave = k; }
  const st = stile(s.vista, dati.rete.soglie_min.indexOf(s.soglia));
  mappa.setPaintProperty(L_RETE, 'line-color', st.colore);
  mappa.setFilter(L_PERSO, st.perso);
  mappa.setLayoutProperty(L_PERSO, 'visibility', acceso && st.mostraPerso ? 'visible' : 'none');
  mappa.setPaintProperty(L_SERV, 'icon-opacity', ['case', ['==', ['get', 'cat'], s.cat], 1, 0.4]);
  const solo = ['any', ['==', ['get', 'cat'], s.cat], ['!=', ['get', 'cat'], 'monumenti']]; // i 4.000 monumenti affollerebbero la mappa
  mappa.setFilter(L_SERV, solo); mappa.setFilter(L_SERV_ET, solo);
  disegnaLegenda();
}

let acceso = false;
let serviziPronti = false;
export function suCambioIsocrone(on) {
  acceso = on;
  if (legenda) legenda.hidden = !on;
  if (on) carica().then(applica).catch(() => {});
  else if (mappa?.getLayer(L_PERSO)) mappa.setLayoutProperty(L_PERSO, 'visibility', 'none');
}

export function aggiungiSorgentiIsocrone(map) {
  map.addSource(SRC_RETE, { type: 'geojson', data: vuoto });
  map.addSource(SRC_SERV, { type: 'geojson', data: vuoto });
}

export function aggiungiLayerIsocrone(map) {
  mappa = map;
  const nascosto = { visibility: 'none' };
  for (const [cat, colore] of Object.entries(COLORI_SERVIZIO)) if (!map.hasImage(`strade-iso-${cat}`)) map.addImage(`strade-iso-${cat}`, disegnaIcona(cat, colore), { pixelRatio: 2 });
  map.addLayer({ id: L_RETE, type: 'line', source: SRC_RETE, minzoom: 10, layout: { 'line-cap': 'round', ...nascosto }, paint: { 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.8, 14, 2, 17, 4], 'line-opacity': 0.9, 'line-color': COLORI_CLASSE[0] } });
  map.addLayer({ id: L_PERSO, type: 'line', source: SRC_RETE, minzoom: 10, layout: { 'line-cap': 'round', ...nascosto }, paint: { 'line-color': COLORE_PERSO, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.6, 14, 3.6, 17, 6] } });
  map.addLayer({ id: L_SERV, type: 'symbol', source: SRC_SERV, layout: { ...nascosto, 'icon-image': ['concat', 'strade-iso-', ['get', 'cat']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.55, 13, 0.8, 16, 1.15], 'icon-allow-overlap': true, 'icon-ignore-placement': true,
    'symbol-sort-key': ['match', ['get', 'cat'], 'ps', 5, 'uffici', 4, 'scuola', 3, 'monumenti', 2, 1] } });
  map.addLayer({ id: L_SERV_ET, type: 'symbol', source: SRC_SERV, minzoom: 13.5, layout: { ...nascosto, 'text-field': ['get', 'nome'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-optional': true },
    paint: { 'text-color': '#1d2330', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } });
  registraTooltipStrati(map, [{ layers: [L_SERV], icona: 'strada', sezione: 'Analisi strade', colore: () => COLORI_SERVIZIO.fermata, campione: () => null,
    modello: p => ({ titolo: p.nome || tl('Senza nome'), sottotitolo: p.tipo || '', righe: p.dove ? [p.dove] : [] }) }]);
}

export function creaLegendaIsocrone() {
  legenda = el('div', 'legenda lg-sg lg-strade-iso'); legenda.hidden = true;
  legenda.append(el('strong', null, 'Isocrone: minuti di viaggio dal servizio più vicino'));
  corpo = el('div'); legenda.append(corpo);
  legenda.append(el('p', 'uffici-nota', 'Il tempo «con la pendenza» è quello del verso più lento tra andata e ritorno (formula di Tobler; in carrozzina sono chiusi scale e tratti oltre l’8%). Percorso sulla rete OpenStreetMap, stime di supporto, non misure ufficiali.'));
  document.getElementById('legende').append(legenda);
  disegnaLegenda();
}
