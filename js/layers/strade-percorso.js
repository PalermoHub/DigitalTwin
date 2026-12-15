import { localeIntl, t, tl } from '../core/i18n.js';
import { titoloConInfo } from '../core/info-grafico.js';
import { percorso, limiteMinimo, nodoVicino, lineaPercorso, profiloPercorso, puntoLungoLinea, MEZZI, distanzaRetta, indiceDeviazione, LIMITE_STANDARD, LIMITE_MAX } from './strade/percorso.js';
import { caricaRete } from './strade/rete.js';
import { trascinaSullaMappa } from './strade/trascina.js';
import { creaGrafico } from './strade/grafico.js';

// «Percorso»: il tragitto più rapido tra due punti in carrozzina, in bici o in e-bike (Dijkstra nel browser sul grafo di
// dati/analisi-strade/router_rete.json): evita le scale e, in carrozzina, i tratti più ripidi del limite scelto.
const SRC = 'strade-perc', SRC_SONDA = 'strade-perc-sonda';
export const L_BORDO = 'strade-perc-bordo', L_LINEA = 'strade-perc-linea', L_SONDA = 'strade-perc-sonda';
const vuoto = { type: 'FeatureCollection', features: [] };
const COLORE = { linea: '#6a1b9a', a: '#1b7837', b: '#c0392b' };
const LIMITE_DA = 3, LIMITE_A = 12;
const num = (x, d = 1) => Number(x).toLocaleString(localeIntl(), { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtM = m => (m >= 1000 ? `${num(m / 1000, 2)} km` : `${Math.round(m)} m`);
const fmtMin = sec => { const m = Math.max(1, Math.round(sec / 60)); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`; };
const pin = (lettera, colore) => `<svg viewBox="0 0 26 36" width="26" height="36" aria-hidden="true" style="pointer-events:none;display:block"><path d="M13 35C13 35 2 21.500 2 13a11 11 0 0 1 22 0c0 8.500-11 22-11 22z" fill="${colore}" stroke="#fff" stroke-width="2"/><text x="13" y="18" text-anchor="middle" font-size="12" font-weight="700" font-family="sans-serif" fill="#fff">${lettera}</text></svg>`;

const s = { mezzo: 'carrozzina', limite: LIMITE_STANDARD, a: null, b: null, avviso: '' };
let mappa = null, grafo = null, legenda = null, corpo = null, popolato = false;
let acceso = false, occupato = false, linea = null, lunghezza = 0, grafico = null;
const marcatori = {};

export const clicRiservato = () => acceso && occupato;

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = tl(testo);
  return e;
}

function scegli(id, ll, adatta = true) {
  if (!grafo) return;
  const v = nodoVicino(grafo, ll.lng, ll.lat);
  if (!v) { s.avviso = 'Nessun incrocio entro 300 m: tocca più vicino a una strada.'; if (marcatori[id] && s[id]) marcatori[id].setLngLat([s[id].lon, s[id].lat]); disegnaLegenda(); return; }
  s.avviso = '';
  s[id] = { nodo: v.nodo, lon: grafo.nodi[2 * v.nodo], lat: grafo.nodi[2 * v.nodo + 1] };
  calcola(adatta);
}

function calcola(adatta) {
  let r = null, libero = null, liberoSensi = null;
  linea = null; lunghezza = 0;
  if (s.a && s.b) {
    r = percorso(grafo, s.a.nodo, s.b.nodo, s.limite, s.mezzo);
    if (r) {
      libero = s.mezzo === 'carrozzina' ? percorso(grafo, s.a.nodo, s.b.nodo, Infinity) : null;
      liberoSensi = MEZZI[s.mezzo].sensiUnici ? percorso(grafo, s.a.nodo, s.b.nodo, s.limite, s.mezzo, true) : null;
      linea = lineaPercorso(grafo, r.passi); lunghezza = r.lunghezza_m;
    }
  }
  mappa.getSource(SRC).setData({ type: 'FeatureCollection', features: linea?.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: linea } }] : [] });
  mappa.getSource(SRC_SONDA).setData(vuoto);
  for (const id of ['a', 'b']) {
    if (s[id]) marcatori[id].setLngLat([s[id].lon, s[id].lat]).addTo(mappa); else marcatori[id].remove();
  }
  if (adatta && linea?.length > 1) {
    const b = new maplibregl.LngLatBounds(); linea.forEach(c => b.extend(c));
    mappa.fitBounds(b, { padding: 90, maxZoom: 17 });
  }
  disegnaLegenda(r, libero, liberoSensi);
}

function riga(k, v) { const d = el('div', 'sg-campo'); d.append(el('span', null, k), el('b')); d.lastChild.textContent = v; return d; }

function risultato(r, libero, liberoSensi) {
  const c = el('div', 'sg-blocco');
  const mz = tl(MEZZI[s.mezzo].nome).toLowerCase();
  c.append(riga('Lunghezza', fmtM(r.lunghezza_m)), riga(`${tl('Tempo')} ${mz}`, fmtMin(r.tempo_s)),
    riga('Salita · discesa', `+${Math.round(r.salita_m)} · −${Math.round(r.discesa_m)} m`), riga('Pendenza massima (20 m)', `${num(r.pmax_pct)}%`),
    riga('Tratti oltre il 5%', fmtM(r.oltre5_m)));
  const retta = distanzaRetta([s.a.lon, s.a.lat], [s.b.lon, s.b.lat]), dev = indiceDeviazione(r.lunghezza_m, retta);
  if (dev != null) c.append(riga('Indice di deviazione', `${num(dev, 2)} · ${tl('linea d’aria')} ${fmtM(retta)}`));
  if (liberoSensi) { const extra = r.lunghezza_m - liberoSensi.lunghezza_m; c.append(riga('Allungamento per i sensi unici', extra > 1 ? `+${fmtM(extra)} · +${fmtMin(r.tempo_s - liberoSensi.tempo_s)}` : tl('nessuno'))); }
  if (r.senza_quota_m > 0) c.append(riga('Tratti senza quota', fmtM(r.senza_quota_m)));
  const nota = [];
  if (s.mezzo !== 'carrozzina') nota.push(t('percorso.nota.mezzi'));
  else if (libero && libero.lunghezza_m < r.lunghezza_m - 1) nota.push(t('percorso.nota.limite', { libero: fmtM(libero.lunghezza_m), pmax: num(libero.pmax_pct), extra: fmtM(r.lunghezza_m - libero.lunghezza_m) }));
  else nota.push(t('percorso.nota.rapido'));
  if (r.senza_quota_m > 0) nota.push(t('percorso.nota.senzaQuota'));
  c.append(el('p', 'uffici-nota', nota.join(' ')));
  return c;
}

function nessuno() {
  const box = el('div', 'sg-blocco');
  if (s.mezzo !== 'carrozzina') { box.append(el('p', 'uffici-nota', 'Nessun percorso: i due punti non sono collegati per questo mezzo (scale, tratti interrotti o sensi unici).')); return box; }
  const min = limiteMinimo(grafo, s.a.nodo, s.b.nodo);
  if (min == null) { box.append(el('p', 'uffici-nota', t('percorso.nessunoMax', { max: LIMITE_MAX }))); return box; }
  box.append(el('p', 'uffici-nota', t('percorso.nessunoLimite', { limite: s.limite, min })));
  const b = el('button', 'sg-pulsante', t('percorso.usa', { min })); b.type = 'button';
  b.addEventListener('click', () => { s.limite = min; calcola(false); });
  box.append(b);
  return box;
}

function disegnaLegenda(r = null, libero = null, liberoSensi = null) {
  if (!corpo) return;
  // due segnaposto da trascinare sulla mappa
  const box = el('div', 'sg-omino-box sg-perc-box');
  for (const [id, lettera, nome] of [['a', 'A', 'Partenza'], ['b', 'B', 'Arrivo']]) {
    const f = el('span', 'sg-omino sg-perc-pin'); f.innerHTML = pin(lettera, COLORE[id]); f.setAttribute('role', 'img'); f.setAttribute('aria-label', `${tl(nome)}: ${tl('trascinami sulla mappa')}`); f.title = tl('Trascinami sulla mappa');
    trascinaSullaMappa(f, mappa, { svg: pin(lettera, COLORE[id]), altezza: 36, pronto: () => !!(mappa && grafo), alRilascio: ll => scegli(id, ll), occupato: v => { occupato = v; } });
    const voce = el('span', 'sg-perc-voce'); voce.append(f, el('span', 'sg-omino-testo', s[id] ? `${nome}: sposta` : nome));
    box.append(voce);
  }
  const mezzo = el('select', 'sg-scelta'); mezzo.setAttribute('aria-label', tl('Mezzo'));
  for (const [id, m] of Object.entries(MEZZI)) { const o = el('option', null, m.nome); o.value = id; o.selected = id === s.mezzo; mezzo.append(o); }
  mezzo.addEventListener('change', () => { s.mezzo = mezzo.value; calcola(true); });
  const campoMezzo = el('label', 'sg-campo'); campoMezzo.append(el('span', null, 'Mezzo'), mezzo);
  const parti = [box, el('p', 'uffici-nota', t('percorso.guida')), campoMezzo];
  if (s.mezzo === 'carrozzina') {
    const sl = el('input'); sl.type = 'range'; sl.min = LIMITE_DA; sl.max = LIMITE_A; sl.step = 1; sl.value = s.limite;
    const et = el('b'); et.textContent = `${s.limite}%`;
    sl.addEventListener('input', () => { s.limite = +sl.value; et.textContent = `${s.limite}%`; calcola(false); });
    const lab = el('label', 'sg-campo'); lab.append(el('span', null, 'Pendenza massima'), sl, et); parti.push(lab);
  }
  const azioni = el('div', 'sg-azioni');
  const inv = el('button', 'sg-pulsante', 'Inverti'); inv.type = 'button'; inv.disabled = !(s.a && s.b);
  inv.addEventListener('click', () => { [s.a, s.b] = [s.b, s.a]; calcola(false); });
  const az = el('button', 'sg-pulsante', 'Azzera'); az.type = 'button'; az.disabled = !(s.a || s.b);
  az.addEventListener('click', () => { s.a = s.b = null; s.avviso = ''; calcola(false); });
  azioni.append(inv, az); parti.push(azioni);
  if (s.avviso) parti.push(el('p', 'uffici-nota', s.avviso));
  if (s.a && s.b) {
    if (r) {
      parti.push(risultato(r, libero, liberoSensi));
      const gr = el('div', 'sg-blocco'); parti.push(titoloConInfo('h4', 'col-graf-titolo', tl('Profilo altimetrico del percorso'), 'strade-percorso-profilo'), gr);
      corpo.replaceChildren(...parti);
      grafico = creaGrafico(gr, { onSonda: m => mappa.getSource(SRC_SONDA).setData(m == null || !linea ? vuoto : { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: puntoLungoLinea(linea, m, lunghezza) } }) });
      grafico.imposta(profiloPercorso(grafo, r.passi), 0, r.lunghezza_m);
      return;
    }
    parti.push(nessuno());
  } else parti.push(el('p', 'uffici-nota', s.a || s.b ? 'Scegli l’altro punto.' : 'Scegli la partenza.'));
  grafico = null;
  corpo.replaceChildren(...parti);
}

export function suCambioPercorso(on) {
  acceso = on;
  if (legenda) legenda.hidden = !on;
  if (!mappa) return;
  if (on) {
    caricaRete().then(r => { grafo = r.grafo; popolato = true; calcola(false); }).catch(() => {});
  } else { occupato = false; for (const m of Object.values(marcatori)) m.remove(); mappa.getSource(SRC_SONDA)?.setData(vuoto); }
}

export function aggiungiSorgentiPercorso(map) { map.addSource(SRC, { type: 'geojson', data: vuoto }); map.addSource(SRC_SONDA, { type: 'geojson', data: vuoto }); }

export function aggiungiLayerPercorso(map) {
  mappa = map;
  const nascosto = { 'line-cap': 'round', 'line-join': 'round', visibility: 'none' };
  map.addLayer({ id: L_BORDO, type: 'line', source: SRC, layout: nascosto, paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 6, 15, 9, 18, 12] } });
  map.addLayer({ id: L_LINEA, type: 'line', source: SRC, layout: nascosto, paint: { 'line-color': COLORE.linea, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3, 15, 6, 18, 9] } });
  map.addLayer({ id: L_SONDA, type: 'circle', source: SRC_SONDA, layout: { visibility: 'none' }, paint: { 'circle-radius': 6, 'circle-color': '#1f6f8b', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5 } });
  // segnaposto trascinabili sulla mappa: al rilascio si agganciano all'incrocio più vicino
  for (const [id, lettera] of [['a', 'A'], ['b', 'B']]) {
    const e = document.createElement('div');
    e.setAttribute('role', 'img'); e.setAttribute('aria-label', `${tl(id === 'a' ? 'Partenza' : 'Arrivo')}: ${tl('trascinami per spostarlo')}`); e.title = tl('Trascinami');
    e.style.cssText = 'width:26px;height:36px;cursor:grab;touch-action:none;filter:drop-shadow(0 2px 2px rgba(0,0,0,.45))';
    e.innerHTML = pin(lettera, COLORE[id]);
    const m = new maplibregl.Marker({ element: e, draggable: true, anchor: 'bottom' });
    m.on('dragstart', () => { occupato = true; });
    m.on('dragend', () => { scegli(id, m.getLngLat(), false); setTimeout(() => { occupato = false; }, 0); });
    marcatori[id] = m;
  }
}

export function creaLegendaPercorso() {
  legenda = el('div', 'legenda lg-sg lg-strade-perc'); legenda.hidden = true;
  legenda.append(el('strong', null, 'Percorso: il tragitto più rapido tra due punti'));
  corpo = el('div'); legenda.append(corpo);
  legenda.append(el('p', 'uffici-nota', t('percorso.fonte')));
  document.getElementById('legende').append(legenda);
  disegnaLegenda();
}
