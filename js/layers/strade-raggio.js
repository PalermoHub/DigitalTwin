import { urlDati } from '../core/config.js';
import { localeIntl, tl } from '../core/i18n.js';
import { creaGrafo, nodoVicino } from './strade/percorso.js';
import { raggio, PROFILI } from './strade/raggio.js';
import { geoRaggio, SCALE_RAGGIO, espressioneColore, classeMinuti } from './strade/raggio-mappa.js';
import { graficoColonne } from './terre-bruciate-grafici.js';

// «Dove arrivo»: si sceglie un punto e le strade raggiungibili a piedi (o in carrozzina, bici, e-bike) entro un tempo si colorano per minuti.
// Dijkstra nel browser sul grafo di dati/analisi-strade/router_rete.json (tempo di Tobler con la pendenza, scale, attese ai semafori).
const SRC = 'strade-rag';
export const L_BORDO = 'strade-rag-bordo';
export const L_LINEA = 'strade-rag-linea';
const vuoto = { type: 'FeatureCollection', features: [] };
const COLORI = SCALE_RAGGIO.blu.colori;
const PROFILI_SCELTA = Object.entries(PROFILI);
const NOME_MEZZO = { bici: 'in bici', ebike: 'in e-bike' };
const num = (x, d = 1) => Number(x).toLocaleString(localeIntl(), { minimumFractionDigits: d, maximumFractionDigits: d });

const s = { profilo: 'medio', budget: 15, scale: true, salite: true, semafori: true, origine: null };
let mappa = null, grafo = null, semafori = null, lettura = null, legenda = null, corpo = null, marcatore = null, popup = null;
let acceso = false, inAttesa = false, tempiN = null, distN = null, ris = null, trascina = false, richiesta = 0, ultimo = null;

const OMINO_SVG = '<svg viewBox="0 0 26 40" width="26" height="40" aria-hidden="true" style="pointer-events:none;display:block"><g fill="#f4a21c" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"><circle cx="13" cy="6.5" r="4.6"/><path d="M6.5 14.5c0-2 1.7-3.4 3.6-3.4h3.8c1.9 0 3.6 1.4 3.6 3.4V23H6.5z"/><path d="M7.5 23h4.4v13.5a2.2 2.2 0 0 1-4.4 0zM14.100 23h4.400v13.500a2.200 2.200 0 0 1-4.400 0z"/></g></svg>';
const mezzoDi = () => PROFILI[s.profilo]?.mezzo || null;
const carica = () => (lettura ??= fetch(urlDati('analisi-strade/router_rete.json')).then(r => r.json())
  .then(d => { semafori = Array.isArray(d.semafori) ? new Set(d.semafori) : null; return (grafo = Object.assign(creaGrafo(d), { nomi: d.nomi, nome_arco: d.nome_arco })); })
  .catch(e => { lettura = null; throw e; }));

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = tl(testo);
  return e;
}

// i clic sulla mappa non aprono la scheda mentre si sceglie il punto di partenza (vedi core/scheda.js)
export const clicRiservato = () => acceso && inAttesa;

function calcola() {
  if (!grafo || !s.origine) { ris = null; tempiN = distN = null; mappa.getSource(SRC)?.setData(vuoto); disegnaLegenda(); return; }
  const p = PROFILI[s.profilo], budget = s.budget * 60;
  const r = raggio(grafo, s.origine.nodo, { budget_s: budget, v: p.v, scale: s.scale, salite: s.salite, semafori: s.semafori ? semafori : null, mezzo: mezzoDi() });
  tempiN = r.tempi; distN = r.dist;
  const fc = geoRaggio(grafo, r.archi, budget);
  // chilometri raggiunti per classe di minuti (le classi dividono il tempo scelto in sei parti uguali)
  const km = new Array(COLORI.length).fill(0);
  for (const f of fc.features) km[f.properties.c] += (grafo.archi[f.properties.k][2] || 0) / 1000;
  ris = { km, totale: km.reduce((a, b) => a + b, 0), vuoto: r.archi.length === 0 };
  mappa.getSource(SRC).setData(fc);
  disegnaLegenda();
}

function scegliPunto(ll, aggancia = true) {
  if (!grafo) return;
  const v = nodoVicino(grafo, ll.lng, ll.lat);
  if (!v) { s.avviso = 'Nessun incrocio entro 300 m: tocca più vicino a una strada.'; disegnaLegenda(); return; }
  s.avviso = '';
  s.origine = { nodo: v.nodo, lon: grafo.nodi[2 * v.nodo], lat: grafo.nodi[2 * v.nodo + 1] };
  if (aggancia) marcatore?.setLngLat([s.origine.lon, s.origine.lat]).addTo(mappa);  // durante il trascinamento l'omino segue il mouse: lo si aggancia al nodo solo al rilascio
  calcola();
}

// l'omino della legenda si trascina sulla mappa: un fantasma segue il puntatore e, al rilascio sopra la mappa, sceglie il punto di partenza
function avviaTrascinamento(fig) {
  fig.addEventListener('pointerdown', ev => {
    if (!mappa || !grafo || (ev.button !== undefined && ev.button !== 0)) return;
    ev.preventDefault();
    popup?.remove(); trascina = true; inAttesa = true;
    const g = document.createElement('div');
    g.innerHTML = OMINO_SVG; g.style.cssText = 'position:fixed;z-index:9999;width:26px;height:40px;pointer-events:none;filter:drop-shadow(0 2px 2px rgba(0,0,0,.45));transform:translate(-13px,-40px)';
    document.body.append(g);
    const muovi = e => { g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px'; };
    muovi(ev);
    const fine = e => {
      removeEventListener('pointermove', muovi); removeEventListener('pointerup', fine); removeEventListener('pointercancel', fine);
      g.remove(); trascina = false;
      const r = mappa.getCanvas().getBoundingClientRect();
      if (e.type === 'pointerup' && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
        const sopra = document.elementFromPoint(e.clientX, e.clientY);
        if (sopra && mappa.getContainer().contains(sopra)) scegliPunto(mappa.unproject([e.clientX - r.left, e.clientY - r.top]));
      }
      setTimeout(() => { inAttesa = false; disegnaLegenda(); }, 0);  // dopo il gestore della scheda, che deve ancora vedere il rilascio come riservato
    };
    addEventListener('pointermove', muovi); addEventListener('pointerup', fine); addEventListener('pointercancel', fine);
  });
}

function disegnaLegenda() {
  if (!corpo) return;
  const profilo = el('select', 'sg-scelta'); profilo.setAttribute('aria-label', tl('Chi si muove'));
  for (const [id, p] of PROFILI_SCELTA) { const o = el('option', null, p.nome); o.value = id; o.selected = id === s.profilo; profilo.append(o); }
  profilo.addEventListener('change', () => { s.profilo = profilo.value; if (!PROFILI[s.profilo].mezzo) s.scale = PROFILI[s.profilo].scale; calcola(); });
  const campo = (testo, ctrl) => { const l = el('label', 'sg-campo'); l.append(el('span', null, testo), ctrl); return l; };
  const tempo = el('input'); tempo.type = 'range'; tempo.min = 1; tempo.max = 30; tempo.step = 1; tempo.value = s.budget;
  const etTempo = el('b', null); etTempo.textContent = `${s.budget} min`;
  tempo.addEventListener('input', () => { s.budget = +tempo.value; etTempo.textContent = `${s.budget} min`; calcola(); });
  const riga = campo('Tempo', tempo); riga.append(etTempo);
  const spunta = (testo, chiave) => { const c = el('input'); c.type = 'checkbox'; c.checked = s[chiave]; c.addEventListener('change', () => { s[chiave] = c.checked; calcola(); }); return campo(testo, c); };
  const box = el('div', 'sg-omino-box'), fig = el('span', 'sg-omino');
  fig.innerHTML = OMINO_SVG; fig.setAttribute('role', 'img'); fig.setAttribute('aria-label', tl('Omino da trascinare sulla mappa')); fig.title = tl('Trascinami sulla mappa');
  avviaTrascinamento(fig);
  box.append(fig, el('span', 'sg-omino-testo', s.origine ? 'Trascina l’omino sulla mappa per cambiare il punto di partenza.' : 'Trascina l’omino sulla mappa per scegliere da dove partire.'));
  corpo.replaceChildren(box,
    campo('Chi si muove', profilo), riga, spunta('Tiene conto della pendenza', 'salite'), spunta('Scale praticabili', 'scale'), spunta('Attese ai semafori', 'semafori'));
  if (s.avviso) corpo.append(el('p', 'uffici-nota', s.avviso));
  // classi di minuti e chilometri raggiunti
  const passo = s.budget / COLORI.length;
  const chiavi = el('div', 'sg-chiavi');
  COLORI.forEach((c, k) => { const r = el('div', 'tb-voce'), i = el('i', 'incendi-campione'); i.style.background = c; i.style.borderColor = c; r.append(i, el('span', null, `${num(k * passo, passo < 1 ? 1 : 0)}–${num((k + 1) * passo, passo < 1 ? 1 : 0)} min`)); chiavi.append(r); });
  corpo.append(chiavi);
  if (ris && !ris.vuoto) {
    corpo.append(
      graficoColonne('strade-rag-classi', ris.km.map((v, k) => ({ etichetta: `${num((k + 1) * passo, passo < 1 ? 1 : 0)}′`, valore: v, colore: COLORI[k], breve: num(v, v < 10 ? 1 : 0), testo: `${num(v, 1)} km` })),
        { colore: COLORI[2], nota: tl(`In ${s.budget} minuti ${NOME_MEZZO[mezzoDi()] || 'a piedi'} si raggiungono ${num(ris.totale, 1)} km di strade e sentieri. Ogni colonna sono i chilometri raggiunti in quella fascia di tempo.`) }));
  } else if (s.origine) corpo.append(el('p', 'uffici-nota', 'Da questo punto, con queste scelte, non si raggiunge nessuna strada.'));
}

// tooltip sull'arco toccato: strada, minuti e chilometri dal punto di partenza
function descrivi(k) {
  const a = grafo.archi[k], tu = tempiN[a[0]], tv = tempiN[a[1]], da = tu <= tv ? 0 : 1, nodo = a[da];
  if (!Number.isFinite(tempiN[nodo])) return null;
  const sec = Math.min(s.budget * 60, tempiN[nodo] + (Number.isFinite(tempiN[a[1 - da]]) ? (tempiN[a[1 - da]] - tempiN[nodo]) / 2 : 0)), m = distN[nodo] + (a[2] || 0) / 2;
  const nome = grafo.nome_arco[k] >= 0 ? grafo.nomi[grafo.nome_arco[k]] : null;
  return { titolo: nome || tl('Strada senza nome'), righe: [`${num(m / 1000, m < 1000 ? 2 : 1)} km ${tl('dal punto di partenza')}`, `${Math.max(1, Math.round(sec / 60))} min ${tl(NOME_MEZZO[mezzoDi()] || 'a piedi')}`] };
}

export function suCambioRaggio(on) {
  acceso = on;
  if (legenda) legenda.hidden = !on;
  if (!mappa) return;
  if (on) { carica().then(() => { if (s.origine) calcola(); else disegnaLegenda(); }).catch(() => {}); if (s.origine && marcatore) marcatore.setLngLat([s.origine.lon, s.origine.lat]).addTo(mappa); }
  else { inAttesa = false; marcatore?.remove(); popup?.remove(); mappa.getCanvas().style.cursor = ''; }
}

export function aggiungiSorgentiRaggio(map) { map.addSource(SRC, { type: 'geojson', data: vuoto }); }

export function aggiungiLayerRaggio(map) {
  mappa = map;
  const nascosto = { 'line-cap': 'round', 'line-join': 'round', visibility: 'none' };
  map.addLayer({ id: L_BORDO, type: 'line', source: SRC, layout: nascosto, paint: { 'line-color': '#fff', 'line-opacity': 0.8, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3, 15, 5.5, 18, 8.5] } });
  map.addLayer({ id: L_LINEA, type: 'line', source: SRC, layout: nascosto, paint: { 'line-color': espressioneColore(COLORI), 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.5, 15, 3.5, 18, 6] } });
  // omino trascinabile: il punto di partenza
  const e = document.createElement('div');
  e.setAttribute('role', 'img'); e.setAttribute('aria-label', tl('Punto di partenza: trascinalo per spostarlo')); e.title = tl('Trascinami');
  e.style.cssText = 'width:26px;height:40px;cursor:grab;touch-action:none;filter:drop-shadow(0 2px 2px rgba(0,0,0,.45))';
  e.innerHTML = OMINO_SVG;
  marcatore = new maplibregl.Marker({ element: e, draggable: true, anchor: 'bottom' });
  marcatore.on('dragstart', () => { trascina = true; popup?.remove(); });
  marcatore.on('drag', () => { ultimo = marcatore.getLngLat(); if (!richiesta) richiesta = requestAnimationFrame(() => { richiesta = 0; scegliPunto(ultimo, false); }); });
  marcatore.on('dragend', () => { trascina = false; cancelAnimationFrame(richiesta); richiesta = 0; scegliPunto(marcatore.getLngLat()); });
  map.on('click', ev => { if (!acceso || !inAttesa) return; scegliPunto(ev.lngLat); setTimeout(() => { inAttesa = false; map.getCanvas().style.cursor = ''; disegnaLegenda(); }, 0); });  // dopo il gestore della scheda, che deve ancora vedere il clic come riservato
  popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12, maxWidth: '260px', className: 'traffico-popup-box' });
  map.on('mousemove', L_LINEA, ev => {
    const k = ev.features?.[0]?.properties?.k;
    const r = !acceso || trascina || k == null || !tempiN ? null : descrivi(+k);
    if (!r) { popup.remove(); return; }
    const box = document.createElement('div'), t = document.createElement('strong'); t.textContent = r.titolo; box.append(t);
    for (const riga of r.righe) { const d = document.createElement('div'); d.textContent = riga; box.append(d); }
    popup.setLngLat(ev.lngLat).setDOMContent(box).addTo(map);
  });
  map.on('mouseleave', L_LINEA, () => popup.remove());
}

export function creaLegendaRaggio() {
  legenda = el('div', 'legenda lg-sg lg-strade-rag'); legenda.hidden = true;
  legenda.append(el('strong', null, 'Dove arrivo: strade raggiunte entro un tempo'));
  corpo = el('div'); legenda.append(corpo);
  legenda.append(el('p', 'uffici-nota', 'Tempi a piedi con la formula di Tobler (più lenti in salita e in discesa ripida) lungo la rete di OpenStreetMap; velocità e attese sono preset editoriali, non misure. In carrozzina sono chiuse le scale.'));
  document.getElementById('legende').append(legenda);
  disegnaLegenda();
}
