// Rosa degli orientamenti degli edifici in vista (legenda di «Edificato», «Edifici 3D» e «Edifici fotorealistici»).
// L'asse di ogni edificio è la direzione del suo lato più lungo, in gradi dal nord della mappa, da 0 a 180 (l'asse non ha verso).
// Vale per tutti gli edifici, anche quasi quadrati (lì il lato più lungo può essere uno o l'altro dei due perpendicolari). Calcolo dagli edifici caricati in mappa.
import { localeIntl, t } from '../core/i18n.js';
import { apriGrande, titoloConInfo } from '../core/info-grafico.js';

export const ID_INFO = 'edifici-orientamenti';
export const SETTORI = 36;          // da 5° ciascuno sui 180° dell'asse, poi specchiati: la rosa è simmetrica
const RAD = Math.PI / 180;
export const COLORI = ['#c8693a', '#3f7f96']; // prima e seconda famiglia dominante
// Fuori dalle due famiglie: un colore per ciascuna delle 8 coppie di punti cardinali (N–S, NNE–SSO, NE–SO … NNO–SSE)
export const COLORI_ALTRI = ['#6a4c93', '#5b8c3e', '#d4a72c', '#b8577a', '#2f3e5c', '#7a5c43', '#9aa83a', '#a23b3b'];
/** Coppia di punti cardinali (0–7) del settore i, dal centro del settore. */
export const coppia = i => Math.round((i + 0.5) * (180 / SETTORI) / 22.5) % 8;

/** Asse (0–180°) dell'anello esterno [[lng, lat], …]: direzione del lato più lungo; null se degenere. */
export function asseEdificio(anello) {
  if (!anello || anello.length < 4) return null;
  const k = Math.cos(anello[0][1] * RAD); // i gradi di longitudine accorciano con la latitudine
  let lungo = 0, az = 0;
  for (let i = 1; i < anello.length; i++) {
    const dx = (anello[i][0] - anello[i - 1][0]) * k, dy = anello[i][1] - anello[i - 1][1], l = Math.hypot(dx, dy);
    if (l > lungo) { lungo = l; az = Math.atan2(dx, dy); }
  }
  return lungo ? { gradi: (((az / RAD) % 180) + 180) % 180 } : null;
}

const anelli = g => (g?.type === 'Polygon' ? [g.coordinates[0]] : g?.type === 'MultiPolygon' ? g.coordinates.map(c => c[0]) : []);

/** Conta gli assi dei poligoni: { settori: [n × SETTORI], validi, assi }. `features` GeoJSON; i doppioni (stesso id tra due tile) si contano una volta. */
export function contaOrientamenti(features) {
  const settori = new Array(SETTORI).fill(0);
  const visti = new Set();
  const assi = new Map(); // id edificio -> settore (0–35): serve a colorare le impronte
  let validi = 0;
  for (const f of features) {
    const id = f.id ?? f.properties?.fid;
    if (id != null) { if (visti.has(id)) continue; visti.add(id); }
    for (const anello of anelli(f.geometry)) {
      const a = asseEdificio(anello);
      if (!a) continue;
      const k = Math.floor(a.gradi / (180 / SETTORI)) % SETTORI;
      settori[k]++;
      validi++;
      if (id != null && !assi.has(id)) assi.set(id, k); // un edificio con più parti prende l'asse della prima
    }
  }
  return { settori, validi, assi };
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

/** Colore del settore: arancio e azzurro per le due famiglie, per gli altri quello della coppia di punti cardinali. */
export function coloreSettore(i, fam) {
  const n = SETTORI, k = fam.findIndex(f => ((i - f.da + n) % n) < 5);
  return k < 0 ? COLORI_ALTRI[coppia(i)] : COLORI[k];
}

/** {id edificio → colore}, per tematizzare le impronte (stessa mappa dei colori dei volumi 3D). */
export function coloriEdifici(assi, fam) {
  const m = new Map();
  for (const [id, k] of assi) m.set(id, coloreSettore(k, fam));
  return m;
}

/** Voci della legenda dei colori in mappa: { colore, testo, n }. Le classi senza edifici si saltano.
 *  `neutro` è il colore di fondo degli edifici non calcolati: voce senza conteggio. */
export function vociColori({ settori }, fam, neutro) {
  const passo = 180 / SETTORI;
  const voci = fam.map((f, k) => ({ colore: COLORI[k], testo: t('edifici.rosa.chiave.famiglia', { da: Math.round(f.da * passo), a: Math.round((f.da + 5) * passo), c: `${punto16((f.da + 2.5) * passo)}–${punto16((f.da + 2.5) * passo + 180)}` }), n: f.quota }));
  COLORI_ALTRI.forEach((colore, k) => {
    const n = settori.reduce((x, v, i) => (coloreSettore(i, fam) === colore ? x + v : x), 0);
    voci.push({ colore, testo: t('edifici.rosa.chiave.altri', { c: `${punto16(k * 22.5)}–${punto16(k * 22.5 + 180)}` }), n });
  });
  const piene = voci.filter(v => v.n > 0);
  if (neutro) piene.push({ colore: neutro, testo: t('edifici.rosa.chiave.neutro'), n: null });
  return piene;
}

// Punto cardinale a 16 settori (N, NNE, NE, ENE…) per un angolo dal nord; l'ovest prende la sigla della lingua.
const PUNTI16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const punto16 = gradi => PUNTI16[Math.round((((gradi % 360) + 360) % 360) / 22.5) % 16].replace(/W/g, t('edifici.rosa.ovest'));

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
const num = (v, d = 0) => v.toLocaleString(localeIntl(), { minimumFractionDigits: d, maximumFractionDigits: d });

// Settore circolare dal centro: raggio r, angolo dal nord a0–a1 (gradi, senso orario)
function spicchio(r, a0, a1) {
  const pt = (rr, a) => `${(rr * Math.sin(a * RAD)).toFixed(1)} ${(-rr * Math.cos(a * RAD)).toFixed(1)}`;
  return `M0 0 L${pt(r, a0)} A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${pt(r, a1)} Z`;
}

/** Riquadro con la rosa. conteggi = { settori, validi }; null = nessun edificio in vista. */
export function rosaOrientamenti(conteggi, neutro, grande = false) {
  const box = document.createElement('div');
  box.className = 'col-graf tb-graf rosa-edifici';
  const titolo = t(`info.${ID_INFO}.titolo`);
  const ingrandisci = () => apriGrande(titolo, () => {
    const copia = document.createElement('div');
    copia.className = 'lg-edifici'; // stessi stili della legenda nel pannello
    copia.append(rosaOrientamenti(conteggi, neutro, true));
    const vista = box.querySelector('.rosa-vista')?.getAttribute('transform');
    if (vista) copia.querySelector('.rosa-vista')?.setAttribute('transform', vista);
    return copia;
  });
  box.append(titoloConInfo('h4', 'col-graf-titolo', titolo, ID_INFO, !grande && conteggi?.validi ? ingrandisci : undefined));
  if (!conteggi || !conteggi.validi) {
    const p = document.createElement('p');
    p.className = 'col-graf-nota';
    p.textContent = t('edifici.rosa.vuoto');
    box.append(p);
    return box;
  }
  const { settori, validi } = conteggi, n = settori.length, passo = 180 / n;
  const fam = famiglie(settori);
  const colore = i => coloreSettore(i, fam);
  const R = 68, max = Math.max(...settori);
  const svg = s('svg', { viewBox: '-100 -100 200 200', role: 'img', class: 'tb-svg rosa-svg' });
  const quota = fam.reduce((x, f) => x + f.quota, 0) / validi * 100;
  svg.setAttribute('aria-label', t('edifici.rosa.aria', { n: num(validi), q: num(quota, 0) }));
  for (let k = 1; k <= 5; k++) svg.append(s('circle', { r: (R * k / 5).toFixed(1), class: k === 5 ? 'rosa-anello rosa-bordo' : 'rosa-anello' }));
  for (let a = 0; a < 180; a += 45) { // assi N-S, NE-SO, E-O, SE-NO
    const x = R * Math.sin(a * RAD), y = -R * Math.cos(a * RAD);
    svg.append(s('line', { x1: x.toFixed(1), y1: y.toFixed(1), x2: (-x).toFixed(1), y2: (-y).toFixed(1), class: 'rosa-anello' }));
  }
  for (let i = 0; i < n; i++) {
    const r = Math.max(settori[i] / max * R, settori[i] ? 1.5 : 0);
    for (const base of [i * passo, 180 + i * passo]) { // ogni asse si disegna su entrambi i lati
      const p = s('path', { d: spicchio(r, base, base + passo), fill: colore(i), class: 'rosa-spicchio' });
      const tit = s('title'); tit.textContent = t('edifici.rosa.settore', { da: Math.round(i * passo), a: Math.round((i + 1) * passo), n: num(settori[i]) });
      p.append(tit); svg.append(p);
    }
  }
  // gli otto punti cardinali, fuori dal cerchio; l'ovest ha la sigla della lingua (O / W)
  const [N, E, S, O] = ['N', 'E', 'S', t('edifici.rosa.ovest')]; // sigle dei punti cardinali, uguali in italiano e inglese tranne l'ovest
  [[N, 0], [N + E, 45], [E, 90], [S + E, 135], [S, 180], [S + O, 225], [O, 270], [N + O, 315]].forEach(([testo, az]) => {
    const e = s('text', { x: ((R + 11) * Math.sin(az * RAD)).toFixed(1), y: (-(R + 11) * Math.cos(az * RAD) + 3).toFixed(1), 'text-anchor': 'middle', class: 'rosa-punto' });
    e.textContent = testo; svg.append(e);
  });
  // direzione verso cui guarda la mappa (il «su» dello schermo): un triangolo sul bordo che ruota con l'azimut; la rosa resta ferma
  const vista = s('g', { class: 'rosa-vista' });
  const tv = s('title'); tv.textContent = t('edifici.rosa.vista');
  vista.append(tv, s('path', { d: 'M0 -97 L-4.5 -88 L4.5 -88 Z', class: 'rosa-vista-freccia' }));
  svg.append(vista);
  box.append(svg);
  const legenda = document.createElement('div');
  legenda.className = 'rosa-famiglie';
  const titoloFam = document.createElement('h5');
  titoloFam.textContent = t('edifici.rosa.dominanti');
  legenda.append(titoloFam);
  const riga = document.createElement('div');
  riga.className = 'rosa-famiglie-riga';
  fam.forEach((f, k) => {
    const da = f.da * passo, a = da + 5 * passo, centro = da + 2.5 * passo;
    const r = document.createElement('div');
    r.style.color = COLORI[k];
    const g = document.createElement('strong'); g.textContent = `${Math.round(da)}–${Math.round(a)}°`;
    const asse = document.createElement('span'); asse.textContent = t('edifici.rosa.asse', { a: `${punto16(centro)}–${punto16(centro + 180)}` });
    const q = document.createElement('small'); q.textContent = t('edifici.rosa.quota', { q: num(f.quota / validi * 100, 0) });
    r.append(g, asse, q); riga.append(r);
  });
  legenda.append(riga);
  box.append(legenda);
  const chiave = document.createElement('div');
  chiave.className = 'rosa-chiave';
  const titoloChiave = document.createElement('h5');
  titoloChiave.textContent = t('edifici.rosa.chiave.titolo');
  const elenco = document.createElement('ul');
  for (const v of vociColori(conteggi, fam, neutro)) {
    const li = document.createElement('li');
    const campione = document.createElement('i');
    campione.style.background = v.colore;
    li.append(campione, v.n == null ? v.testo : `${v.testo}: ${num(v.n)}`);
    elenco.append(li);
  }
  chiave.append(titoloChiave, elenco);
  box.append(chiave);
  const nota = document.createElement('p');
  nota.className = 'col-graf-nota';
  nota.textContent = t('edifici.rosa.nota', { q: num(quota, 0), n: num(validi) }) + ' ' + t('edifici.rosa.specchio');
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

/** Ruota l'indicatore di vista all'azimut della mappa (gradi); si chiama a ogni rotazione senza ridisegnare la rosa. */
export function orientaVista(radice, azimut) {
  radice?.querySelector('.rosa-vista')?.setAttribute('transform', `rotate(${(azimut || 0).toFixed(1)})`);
}
