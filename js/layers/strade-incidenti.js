import { localeIntl, tl } from '../core/i18n.js';
import { titoloConInfo } from '../core/info-grafico.js';
import { graficoColonne } from './terre-bruciate-grafici.js';
import { annate, righeClassi, lettura, classificaVie, COLORI_CLASSE } from './strade/incidenti.js';

// Incidenti stradali 2015–2023 agganciati alla via più vicina (Polizia Municipale; mai punti: solo conteggi per via, anno e classe di pendenza).
// Lo strato colora le strade per numero di incidenti; la legenda ha i grafici: anno per anno, tasso per classe di pendenza e le vie più pericolose.
export const COLORI_INCIDENTI = ['#d4d9e1', '#fdd49e', '#fc8d59', '#d7301f', '#7f0000'];
export const SOGLIE_INCIDENTI = [1, 10, 50, 150];
export const NOMI_INCIDENTI = ['nessuno', '1–9 incidenti', '10–49 incidenti', '50–149 incidenti', '150 o più incidenti'];
export const coloreIncidenti = ['step', ['get', 'inc'], COLORI_INCIDENTI[0], 1, COLORI_INCIDENTI[1], 10, COLORI_INCIDENTI[2], 50, COLORI_INCIDENTI[3], 150, COLORI_INCIDENTI[4]];

const num = (v, d = 0) => Number(v).toLocaleString(localeIntl(), { minimumFractionDigits: d, maximumFractionDigits: d });
const GRUPPI = [['tutte', 'Tutte le strade'], ['principali', 'Strade principali'], ['locali', 'Strade locali']];

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = tl(testo);
  return e;
}

export function chiaveGravi(r) { return `${num(r.n)} · ${r.gravi}${r.mortali ? ` · ${r.mortali}` : ''}`; }

// Grafici e classifica; `vaiA(id)` porta la mappa sulla via scelta.
export function graficiIncidenti(inc, vaiA) {
  const radice = el('div', 'col-grafici tb-grafici');
  radice.append(graficoColonne('strade-inc-anni', annate(inc).map(a => ({ etichetta: String(a.anno), valore: a.mancante ? 0 : a.n, breve: a.mancante ? '—' : undefined, testo: a.mancante ? tl('dato assente') : `${num(a.n)}` })),
    { colore: '#d7301f', nota: tl(`Incidenti dal ${inc.anni[0]} al ${inc.anni.at(-1)}: ${num(inc.totale.incidenti)}, di cui ${num(inc.totale.gravi)} con prognosi riservata o morte e ${num(inc.totale.mortali)} mortali.${inc.anni_mancanti?.length ? ` Nella fonte manca il ${inc.anni_mancanti.join(', ')}: è un dato assente, non un anno senza incidenti.` : ''}`) }));
  // tasso per classe di pendenza, con scelta del tipo di strada (il traffico delle principali è molto diverso da quello delle locali)
  const box = el('div'); let gruppo = 'tutte';
  const scelta = el('select', 'sg-scelta'); scelta.setAttribute('aria-label', tl('Tipo di strada'));
  for (const [id, nome] of GRUPPI) { const o = el('option', null, nome); o.value = id; scelta.append(o); }
  const disegna = () => {
    const righe = righeClassi(inc, gruppo), l = lettura(inc, gruppo);
    box.replaceChildren(graficoColonne('strade-inc-pendenza', righe.map(r => ({ etichetta: r.id === 'non accessibile' ? '>12%' : r.nome.split(' ').at(-1), valore: r.tasso ?? 0, colore: COLORI_CLASSE[r.id], breve: r.tasso == null ? '—' : num(r.tasso, 2), testo: tl(r.etichetta) })),
      { nota: tl(l ? l.testo : 'Incidenti per km di via e per anno, per classe di pendenza media della via.') }));
  };
  scelta.addEventListener('change', () => { gruppo = scelta.value; disegna(); });
  const intest = titoloConInfo('h4', 'col-graf-titolo', tl('Incidenti per km, per pendenza'), 'strade-inc-pendenza');
  disegna();
  radice.append(intest, scelta, box);
  // le vie con più incidenti per km (gravità pesata)
  const lista = el('ol', 'sg-vie');
  for (const r of classificaVie(inc, 'km').slice(0, 10)) {
    const li = el('li'), b = el('button', 'sg-via', `${r.nome}`); b.type = 'button';
    b.append(el('small', null, ` ${chiaveGravi(r)}`));
    b.addEventListener('click', () => vaiA?.(r.id));
    li.append(b); lista.append(li);
  }
  radice.append(titoloConInfo('h4', 'col-graf-titolo', tl('Le vie più pericolose'), 'strade-inc-vie'), el('p', 'col-graf-nota', 'Gravità pesata per km e per anno (morto 5, prognosi riservata 3, feriti 1, solo cose 0,2); incidenti · gravi · mortali. Tocca una via per vederla in mappa.'), lista);
  return radice;
}
