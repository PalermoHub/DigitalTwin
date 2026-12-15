// Profilo altimetrico disegnato dentro la scheda «Analisi strade»: il grafico SVG di strade/grafico.js, caricato alla prima apertura.
// I profili stanno in gruppi da 100 vie (dati/analisi-strade/profili/pNNN.json, scritti da scripts/analisi_strade.py).
import { urlDati } from '../../core/config.js';
import { tl } from '../../core/i18n.js';
import { creaGrafico } from './grafico.js';
import { titoloConInfo } from '../../core/info-grafico.js';

const gruppi = new Map(); // numero del gruppo -> promessa del file
export const gruppoDi = id => String(Math.floor(Number(id.slice(1)) / 100)).padStart(3, '0');
export function leggiProfilo(id) {
  const g = gruppoDi(id);
  if (!gruppi.has(g)) gruppi.set(g, fetch(urlDati(`analisi-strade/profili/p${g}.json`)).then(r => r.json()).catch(e => { gruppi.delete(g); throw e; }));
  return gruppi.get(g).then(d => d[id] ?? null);
}

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = tl(testo);
  return e;
}

export function profiloDom(id, { onSonda } = {}) {
  const radice = el('div', 'strade-profilo');
  radice.append(titoloConInfo('strong', 'strade-titolo', tl('Profilo altimetrico'), 'strade-profilo'));
  const corpo = el('div'); radice.append(corpo);
  corpo.append(el('p', 'uffici-nota', 'Carico il profilo…'));
  leggiProfilo(id).then(p => {
    corpo.replaceChildren();
    if (!p?.segmenti?.length) { corpo.append(el('p', 'uffici-nota', 'Quote non disponibili per questa via (fuori dalla copertura del DTM).')); return; }
    const host = el('div'); corpo.append(host);
    const g = creaGrafico(host, { onSonda: onSonda ?? (() => {}) });
    g.imposta(p, 0, p.d[p.d.length - 1]);
    corpo.append(el('p', 'uffici-nota', 'Passa sul grafico per leggere la quota. Quote del DTM 5 m, filtrate; il profilo è esagerato: le altezze sono ingrandite rispetto alle distanze.'));
  }).catch(() => { corpo.replaceChildren(el('p', 'uffici-nota', 'Profilo non disponibile.')); });
  return radice;
}
