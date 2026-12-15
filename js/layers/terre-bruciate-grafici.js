// Grafici delle terre bruciate di Palermo (legenda del layer): stato dei divieti, ettari per anno di incendio,
// quando scade il divieto di edificazione, ripetizione degli incendi e stagione. Cifre da `statistiche()` (terre-bruciate-regole.js).
import { localeIntl, t, tl, tn } from '../core/i18n.js';
import { titoloConInfo } from '../core/info-grafico.js';
import { COLORI, COLORI_RICORRENZA, PUNTI, SOGLIE, STATI } from './terre-bruciate-regole.js';
import { etichettaStato } from './scheda-terre-bruciate.js';

const NS = 'http://www.w3.org/2000/svg';
const L = 300, H = 120, M = { s: 4, d: 4, t: 14, b: 18 }; // viewBox e margini (in alto l'etichetta del valore, in basso l'anno)
// iniziali dei mesi nella lingua dell'interfaccia
export const mesiBrevi = () => { const f = new Intl.DateTimeFormat(localeIntl(), { month: 'narrow', timeZone: 'UTC' }); return Array.from({ length: 12 }, (_, i) => f.format(new Date(Date.UTC(2024, i, 1)))); };

const num = (v, d = 0) => v.toLocaleString(localeIntl(), { minimumFractionDigits: d, maximumFractionDigits: d });
const s = (tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = testo;
  return e;
}

// Geometria pura (testabile): una colonna per elemento, altezza proporzionale al valore.
export function colonne(valori, { l = L, h = H, m = M } = {}) {
  const max = Math.max(...valori, 0) || 1;
  const passo = (l - m.s - m.d) / (valori.length || 1);
  return valori.map((v, i) => {
    const alt = (v / max) * (h - m.t - m.b);
    return { x: m.s + i * passo + passo * 0.12, larghezza: passo * 0.76, y: h - m.b - alt, altezza: alt };
  });
}

// Scheda del grafico: titolo con «i», figura e nota di lettura.
function riquadro(id, figura, nota) {
  const box = el('div', 'col-graf tb-graf');
  box.append(titoloConInfo('h4', 'col-graf-titolo', t(`info.${id}.titolo`), id), figura);
  if (nota) box.append(el('p', 'col-graf-nota', nota));
  return box;
}

/** Colonne verticali. voci = [{ etichetta, valore, colore?, testo }]; `testo` = lettura accessibile del valore. */
export function graficoColonne(id, voci, { colore = COLORI.edificazione, nota } = {}) {
  const geo = colonne(voci.map(v => v.valore));
  const svg = s('svg', { viewBox: `0 0 ${L} ${H}`, role: 'img', class: 'tb-svg' });
  svg.setAttribute('aria-label', `${t(`info.${id}.titolo`)}: ${voci.map(v => `${v.etichetta} ${v.testo}`).join('; ')}`);
  svg.append(s('line', { x1: M.s, x2: L - M.d, y1: H - M.b, y2: H - M.b, class: 'tb-asse' }));
  const piccole = voci.length > 12;
  voci.forEach((v, i) => {
    const g = geo[i];
    const barra = s('rect', { x: g.x.toFixed(1), y: g.y.toFixed(1), width: g.larghezza.toFixed(1), height: Math.max(g.altezza, v.valore > 0 ? 1 : 0).toFixed(1), fill: v.colore ?? colore, rx: 1 });
    const titolo = s('title'); titolo.textContent = `${v.etichetta}: ${v.testo}`; barra.append(titolo);
    svg.append(barra);
    const et = s('text', { x: (g.x + g.larghezza / 2).toFixed(1), y: H - 5, 'text-anchor': 'middle', class: 'tb-et' });
    et.textContent = piccole ? `’${String(v.etichetta).slice(-2)}` : v.etichetta; svg.append(et);
    if (v.valore >= 0.5 && !piccole) {
      const val = s('text', { x: (g.x + g.larghezza / 2).toFixed(1), y: (g.y - 3).toFixed(1), 'text-anchor': 'middle', class: 'tb-val' });
      val.textContent = v.breve ?? num(v.valore); svg.append(val);
    }
  });
  return riquadro(id, svg, nota);
}

const pc = n => `${num(n, 1)}%`;
const quanti = (n, p) => Math.max(1, Math.ceil((n * p) / 100));

/** Curva di concentrazione: ascisse = % degli incendi dal più esteso, ordinate = % cumulata degli ettari. conc = { n, curva, quote }. */
export function graficoConcentrazione(conc) {
  const [W, A, m] = [300, 190, { s: 34, d: 8, t: 8, b: 30 }];
  const x = p => m.s + (p / 100) * (W - m.s - m.d);
  const y = q => A - m.b - (q / 100) * (A - m.b - m.t);
  const frase = (p, q) => t('terre.conc.punto', { p: num(p, 1), incendi: tn('incendi.n', quanti(conc.n, p)), q: num(q, 1) });
  const punti = [[0, 0], ...PUNTI.map((p, i) => [p, conc.curva[i]])];
  const svg = s('svg', { viewBox: `0 0 ${W} ${A}`, role: 'group', class: 'tb-svg' });
  svg.setAttribute('aria-label', t('info.tb-concentrazione.titolo'));
  for (const g of [0, 25, 50, 75, 100]) {
    svg.append(s('line', { x1: m.s, x2: W - m.d, y1: y(g), y2: y(g), class: 'tb-asse' }));
    const e1 = s('text', { x: m.s - 4, y: y(g) + 3, 'text-anchor': 'end', class: 'tb-et' }); e1.textContent = String(g);
    const e2 = s('text', { x: x(g), y: A - m.b + 12, 'text-anchor': 'middle', class: 'tb-et' }); e2.textContent = String(g);
    svg.append(e1, e2);
  }
  const asse = s('text', { x: (W + m.s) / 2, y: A - 4, 'text-anchor': 'middle', class: 'tb-et' }); asse.textContent = t('terre.conc.asse');
  svg.append(asse,
    s('line', { x1: x(0), y1: y(0), x2: x(100), y2: y(100), class: 'tb-diag' }),
    s('path', { d: `M${x(0)},${y(0)} ${punti.map(([p, q]) => `L${x(p).toFixed(1)},${y(q).toFixed(1)}`).join(' ')} L${x(100)},${y(0)} Z`, class: 'tb-area' }),
    s('path', { d: punti.map(([p, q], i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)},${y(q).toFixed(1)}`).join(' '), class: 'tb-linea' }));
  const lettura = el('p', 'col-graf-nota', t('terre.conc.tocca'));
  PUNTI.forEach((p, i) => {
    const c = s('circle', { cx: x(p), cy: y(conc.curva[i]), r: SOGLIE.includes(p) ? 3.5 : 2.5, tabindex: 0, role: 'img', class: SOGLIE.includes(p) ? 'tb-pt tb-pt-chiave' : 'tb-pt' });
    const testo = frase(p, conc.curva[i]);
    c.setAttribute('aria-label', testo);
    const tt = s('title'); tt.textContent = testo; c.append(tt);
    const dire = () => { lettura.textContent = testo; };
    c.addEventListener('mouseenter', dire); c.addEventListener('focus', dire); c.addEventListener('click', dire);
    svg.append(c);
  });
  const q = conc.quote;
  const riassunto = t('terre.nota.concentrazione', {
    n: num(conc.n), k1: quanti(conc.n, 1), q1: pc(q[0]), k10: quanti(conc.n, 10), q10: pc(q[2]), q50: pc(q[4]), resto: pc(Math.round((100 - q[4]) * 10) / 10),
  });
  const fig = el('div'); fig.append(svg, lettura);
  return riquadro('tb-concentrazione', fig, riassunto);
}

/** Barra a segmenti (una sola riga) con legenda. segmenti = [{ etichetta, valore, colore, testo }]. */
export function graficoSegmenti(id, segmenti, nota) {
  const totale = segmenti.reduce((a, g) => a + g.valore, 0) || 1;
  const barra = el('div', 'col-barra');
  barra.setAttribute('role', 'img');
  barra.setAttribute('aria-label', `${t(`info.${id}.titolo`)}: ${segmenti.map(g => `${g.etichetta} ${g.testo}`).join('; ')}`);
  const legenda = el('div', 'col-legenda');
  for (const g of segmenti.filter(x => x.valore > 0)) {
    const seg = el('span', 'col-barra-seg', g.valore / totale >= 0.12 ? `${num((g.valore / totale) * 100)}%` : '');
    seg.style.flexGrow = String(g.valore); seg.style.background = g.colore; seg.style.color = g.chiaro ? '#222' : '#fff';
    seg.title = `${g.etichetta}: ${g.testo} (${num((g.valore / totale) * 100, 1)}%)`;
    barra.append(seg);
    const voce = el('span'); const i = el('i'); i.style.background = g.colore;
    voce.append(i, `${g.etichetta}: `, el('b', null, g.testo)); legenda.append(voce);
  }
  const fig = el('div'); fig.append(barra, legenda);
  return riquadro(id, fig, nota);
}

const ha = v => t('terre.ha', { v: num(v, v < 10 ? 1 : 0) });

/** Tutti i grafici in un contenitore. `st` = statistiche(dati, oggi). */
export function graficiTerreBruciate(st, oggiIso) {
  const radice = el('div', 'col-grafici tb-grafici');
  radice.append(
    graficoSegmenti('tb-stato', STATI.map(k => ({ etichetta: tl(etichettaStato(k)), valore: st.perStato[k].ettari, colore: COLORI[k], chiaro: k === 'scaduto', testo: ha(st.perStato[k].ettari) })),
      t('terre.nota.stato', { particelle: num(STATI.reduce((a, k) => a + st.perStato[k].particelle, 0)), data: oggiIso.split('-').reverse().join('/') })),
    graficoColonne('tb-anni', st.perAnno.map(a => ({ etichetta: String(a.anno), valore: a.ettari, testo: `${ha(a.ettari)}, ${tn('incendi.n', a.incendi)}` })),
      { colore: '#c92a2a', nota: t('terre.nota.anni') }),
    graficoColonne('tb-scadenze', st.scadenze.map(a => ({ etichetta: String(a.anno), valore: a.ettari, testo: ha(a.ettari) })), { nota: t('terre.nota.scadenze') }),
    graficoColonne('tb-scadenze-dest', st.scadenzeDestinazione.map(a => ({ etichetta: String(a.anno), valore: a.ettari, colore: COLORI.destinazione, testo: ha(a.ettari) })), { nota: t('terre.nota.scadenzeDest') }),
    graficoColonne('tb-ricorrenza', st.ricorrenza.map((v, i) => ({ etichetta: i === 3 ? '4+' : String(i + 1), valore: v, colore: COLORI_RICORRENZA[i], testo: ha(v) })), { nota: t('terre.nota.ricorrenza') }),
    graficoColonne('tb-mesi', st.mesi.map((v, i) => ({ etichetta: mesiBrevi()[i], valore: v, testo: tn('incendi.n', v), colore: '#e8590c' })), { nota: t('terre.nota.mesi') }),
    graficoConcentrazione(st.concentrazione),
  );
  return radice;
}
