// Rosa degli orientamenti degli edifici in vista (legenda di «Edificato», «Edifici 3D» e «Edifici fotorealistici»).
// L'asse di ogni edificio è la direzione del suo lato più lungo, in gradi dal nord della mappa, da 0 a 180 (l'asse non ha verso).
// Gli edifici quasi quadrati non hanno un asse maggiore: si contano a parte come «ambigui». Calcolo dagli edifici caricati in mappa.
import { localeIntl, t } from '../core/i18n.js';
import { titoloConInfo } from '../core/info-grafico.js';

export const ID_INFO = 'edifici-orientamenti';
export const SETTORI = 36;          // da 5° ciascuno sui 180° dell'asse, poi specchiati: la rosa è simmetrica
const ALLUNGAMENTO_MIN = 1.15;      // sotto questo rapporto lato lungo / lato corto l'asse è ambiguo
const RAD = Math.PI / 180;
export const COLORI = ['#c8693a', '#3f7f96']; // prima e seconda famiglia dominante
export const COLORE_ALTRI = '#2f3e5c';      // asse valido fuori dalle due famiglie
export const COLORE_AMBIGUO = '#b9b5a8';    // quasi quadrato: senza asse

/** Asse (0–180°) e allungamento dell'anello esterno [[lng, lat], …]; null se degenere. */
export function asseEdificio(anello) {
  if (!anello || anello.length < 4) return null;
  const k = Math.cos(anello[0][1] * RAD); // i gradi di longitudine accorciano con la latitudine
  const p = anello.map(([x, y]) => [x * k, y]);
  let lungo = 0, az = 0;
  for (let i = 1; i < p.length; i++) {
    const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], l = Math.hypot(dx, dy);
    if (l > lungo) { lungo = l; az = Math.atan2(dx, dy); }
  }
  if (!lungo) return null;
  const c = Math.cos(az), s = Math.sin(az);
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (const [x, y] of p) {
    const u = x * s + y * c, v = x * c - y * s; // u lungo l'asse, v di traverso
    if (u < a0) a0 = u; if (u > a1) a1 = u; if (v < b0) b0 = v; if (v > b1) b1 = v;
  }
  const lunghezza = a1 - a0, larghezza = b1 - b0;
  if (!(lunghezza > 0) || !(larghezza > 0)) return null;
  return { gradi: (((az / RAD) % 180) + 180) % 180, allungamento: Math.max(lunghezza, larghezza) / Math.min(lunghezza, larghezza) };
}

const anelli = g => (g?.type === 'Polygon' ? [g.coordinates[0]] : g?.type === 'MultiPolygon' ? g.coordinates.map(c => c[0]) : []);

/** Conta gli assi dei poligoni: { settori: [n × SETTORI], validi, ambigui }. `features` GeoJSON; i doppioni (stesso id tra due tile) si contano una volta. */
export function contaOrientamenti(features) {
  const settori = new Array(SETTORI).fill(0);
  const visti = new Set();
  const assi = new Map(); // id edificio -> settore (0–35) oppure -1 se ambiguo: serve a colorare le impronte
  let validi = 0, ambigui = 0;
  for (const f of features) {
    const id = f.id ?? f.properties?.fid;
    if (id != null) { if (visti.has(id)) continue; visti.add(id); }
    for (const anello of anelli(f.geometry)) {
      const a = asseEdificio(anello);
      if (!a) continue;
      if (a.allungamento < ALLUNGAMENTO_MIN) { ambigui++; if (id != null) assi.set(id, -1); continue; }
      const k = Math.floor(a.gradi / (180 / SETTORI)) % SETTORI;
      settori[k]++;
      validi++;
      if (id != null && !assi.has(id)) assi.set(id, k); // un edificio con più parti prende l'asse della prima
    }
  }
  return { settori, validi, ambigui, assi };
}

/** Le due famiglie dominanti: il picco più alto e il più alto tra i settori lontani almeno 45° (in asse). Ognuna copre ±10° del picco. */
export function famiglie(settori) {
  const n = settori.length, passo = 180 / n;
  const dist = (i, j) => Math.min(Math.abs(i - j), n - Math.abs(i - j)) * passo;
  const somma = i => [-2, -1, 0, 1, 2].reduce((s, d) => s + settori[(i + d + n) % n], 0);
  const picco = esclusi => settori.reduce((m, _, i) => (esclusi.some(e => dist(e, i) < 45) || (m >= 0 && somma(i) <= somma(m)) ? m : i), -1);
  const a = picco([]);
  if (a < 0 || !somma(a)) return [];
  const b = picco([a]);
  return [a, ...(b >= 0 && somma(b) ? [b] : [])].map(i => ({ centro: i, da: (i - 2 + n) % n, quota: somma(i) }));
}

/** Colore del settore: arancio e azzurro per le due famiglie, blu scuro per gli altri assi. */
export function coloreSettore(i, fam) {
  const n = SETTORI, k = fam.findIndex(f => ((i - f.da + n) % n) < 5);
  return k < 0 ? COLORE_ALTRI : COLORI[k];
}

/** {id edificio → colore}, per tematizzare le impronte (stessa mappa dei colori dei volumi 3D). */
export function coloriEdifici(assi, fam) {
  const m = new Map();
  for (const [id, k] of assi) m.set(id, k < 0 ? COLORE_AMBIGUO : coloreSettore(k, fam));
  return m;
}

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
const num = (v, d = 0) => v.toLocaleString(localeIntl(), { minimumFractionDigits: d, maximumFractionDigits: d });

// Settore circolare dal centro: raggio r, angolo dal nord a0–a1 (gradi, senso orario)
function spicchio(r, a0, a1) {
  const pt = (rr, a) => `${(rr * Math.sin(a * RAD)).toFixed(1)} ${(-rr * Math.cos(a * RAD)).toFixed(1)}`;
  return `M0 0 L${pt(r, a0)} A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${pt(r, a1)} Z`;
}

/** Riquadro con la rosa. conteggi = { settori, validi, ambigui }; null = nessun edificio in vista. */
export function rosaOrientamenti(conteggi) {
  const box = document.createElement('div');
  box.className = 'col-graf tb-graf rosa-edifici';
  box.append(titoloConInfo('h4', 'col-graf-titolo', t(`info.${ID_INFO}.titolo`), ID_INFO));
  if (!conteggi || !conteggi.validi) {
    const p = document.createElement('p');
    p.className = 'col-graf-nota';
    p.textContent = t('edifici.rosa.vuoto');
    box.append(p);
    return box;
  }
  const { settori, validi, ambigui } = conteggi, n = settori.length, passo = 180 / n;
  const fam = famiglie(settori);
  const colore = i => coloreSettore(i, fam);
  const R = 62, max = Math.max(...settori);
  const svg = s('svg', { viewBox: '-90 -86 180 172', role: 'img', class: 'tb-svg rosa-svg' });
  const quota = fam.reduce((x, f) => x + f.quota, 0) / validi * 100;
  svg.setAttribute('aria-label', t('edifici.rosa.aria', { n: num(validi), q: num(quota, 0) }));
  for (const f of [0.5, 1]) svg.append(s('circle', { r: (R * f).toFixed(1), class: 'rosa-anello' }));
  svg.append(s('line', { x1: 0, y1: -R, x2: 0, y2: R, class: 'rosa-anello' }), s('line', { x1: -R, y1: 0, x2: R, y2: 0, class: 'rosa-anello' }));
  for (let i = 0; i < n; i++) {
    const r = Math.max(settori[i] / max * R, settori[i] ? 1.5 : 0);
    for (const base of [i * passo, 180 + i * passo]) { // ogni asse si disegna su entrambi i lati
      const p = s('path', { d: spicchio(r, base, base + passo), fill: colore(i), class: 'rosa-spicchio' });
      const tit = s('title'); tit.textContent = t('edifici.rosa.settore', { da: Math.round(i * passo), a: Math.round((i + 1) * passo), n: num(settori[i]) });
      p.append(tit); svg.append(p);
    }
  }
  [['N', 0, -R - 6], ['E', R + 7, 3], ['S', 0, R + 12], [t('edifici.rosa.ovest'), -R - 7, 3]].forEach(([testo, x, y], i) => {
    const e = s('text', { x, y, 'text-anchor': i === 1 ? 'start' : i === 3 ? 'end' : 'middle', class: 'tb-et' });
    e.textContent = testo; svg.append(e);
  });
  box.append(svg);
  const legenda = document.createElement('div');
  legenda.className = 'rosa-famiglie';
  fam.forEach((f, k) => {
    const gradi = `${Math.round(f.da * passo)}–${Math.round(f.da * passo + 5 * passo)}°`;
    const r = document.createElement('div');
    const campione = document.createElement('i'); campione.style.background = COLORI[k];
    const testo = document.createElement('span'); testo.textContent = `${gradi} · ${num(f.quota / validi * 100, 0)}%`;
    r.append(campione, testo); legenda.append(r);
  });
  box.append(legenda);
  const nota = document.createElement('p');
  nota.className = 'col-graf-nota';
  nota.textContent = t('edifici.rosa.nota', { q: num(quota, 0), n: num(validi), a: num(ambigui) });
  box.append(nota);
  return box;
}

/** Edifici in vista tra quelli caricati (doppioni tra tile compresi: li toglie contaOrientamenti). */
export function edificiInVista(map) {
  if (!map.getSource('edificato')) return [];
  const b = map.getBounds();
  const dentro = ([x, y]) => x >= b.getWest() && x <= b.getEast() && y >= b.getSouth() && y <= b.getNorth();
  // i tile caricati arrivano oltre lo schermo: si tengono gli edifici con un vertice dentro la vista
  return map.querySourceFeatures('edificato', { sourceLayer: 'edificato' }).filter(f => anelli(f.geometry).some(a => a.some(dentro)));
}
