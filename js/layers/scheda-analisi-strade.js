// Modello puro della scheda «Analisi strade»: una via di Palermo (strada o sentiero) con pendenza, fondo, sensi di marcia,
// accessibilità e incidenti. Dati: dati/analisi-strade (vie.json, accessibilita.json, incidenti.json, profili/pNNN.json), da scripts/analisi_strade.py.
import { righe } from '../core/scheda-util.js';
import { localeIntl, tl } from '../core/i18n.js';
import { testoAccessibilita, schedaVia } from './strade/accessibilita.js';
import { incidentiVia } from './strade/incidenti.js';
import { quotaA } from './strade/profilo.js';

export const FONTE = 'Strade e sentieri © contributori OpenStreetMap (ODbL); quote dal modello digitale del terreno HR-DTM-5m (Panza et al. 2026, CC BY 4.0); incidenti 2015–2023 (open data, CC BY 4.0). Indici e priorità sono stime di supporto alla lettura, non misure ufficiali.';
export const MAPPA_APP = 'https://palermohub.opendatasicilia.it/analisi_strade.html';
export const LINK_APP = { testo: 'Salite e discese di Palermo: l’app completa', url: MAPPA_APP, icona: 'esterno', suggerimento: 'L’app di PalermoHub con tutti gli strumenti: percorso, isoviste, vista 3D e classifiche' };
export const TIPI = { path: 'sentiero', footway: 'marciapiede o percorso pedonale', pedestrian: 'strada pedonale', residential: 'strada residenziale', service: 'strada di servizio', tertiary: 'strada terziaria', secondary: 'strada secondaria', primary: 'strada primaria', trunk: 'strada extraurbana principale', motorway: 'autostrada', unclassified: 'strada locale', living_street: 'zona residenziale', steps: 'scala', track: 'pista', cycleway: 'pista ciclabile', corridor: 'corridoio' };

const num = (v, d = 0) => Number(v).toLocaleString(localeIntl(), { minimumFractionDigits: d, maximumFractionDigits: d });
const km = m => (m >= 1000 ? `${num(m / 1000, 2)} km` : `${num(m)} m`);

// Voce della scheda. `dinamico` costruisce il profilo altimetrico (disegno in strade-profilo-dom.js); `p` è il profilo, se già letto.
export function voceVia(v, { acc, inc, p, dinamico } = {}) {
  const sent = v.categoria === 'sentiero';
  const a = testoAccessibilita(acc ? schedaVia({ vie: { [v.id]: acc } }, v.id) : null);
  const q = (p?.q || []).filter(x => x != null);
  const i = inc && !sent ? incidentiVia(inc, v.id) : null;
  return {
    chiave: `strade:${v.id}`, peso: 106, strato: 'strade-pendenza', titolo: v.nome || v.nome_odonimo || (sent ? 'Sentiero senza nome' : 'Strada senza nome'), icona: 'strada', sempre: true,
    badge: v.classe,
    gruppi: [
      { titolo: 'Identificazione', righe: righe([['Tipo', tl(TIPI[v.tipo] ?? v.tipo)], ['Categoria', sent ? 'Sentiero' : 'Strada'], ['Lunghezza', km(v.lunghezza_m)]]) },
      { titolo: 'Pendenza', righe: righe([
        ['Salita · discesa', `+${num(v.salita_m)} · −${num(v.discesa_m)} m`], ['Pendenza media', `${num(v.pend_media_pct, 1)}%`], ['Pendenza massima (20 m)', `${num(v.pend_max_pct, 1)}%`],
        ['Quota minima · massima', q.length ? `${num(Math.min(...q))} · ${num(Math.max(...q))} m` : null],
        ['Quota di partenza', p?.d ? `${num(quotaA(p, 0), 1)} m` : null],
      ]) },
      ...(a ? [{ titolo: 'Accessibilità universale', righe: righe([['Punteggio', a.valore], ['Margine d’errore', a.margine.replace('margine ', '')], ['Nota', a.nota]]) }] : []),
      ...(i ? [{ titolo: 'Incidenti', righe: righe([['Incidenti 2015–2023', `${num(i.n)}${i.gravi ? ` · ${i.gravi} gravi` : ''}${i.mortali ? ` · ${i.mortali} mortali` : ''}`]]) }] : []),
    ],
    ...(dinamico && { dinamico }),
    link: [LINK_APP],
    fonte: FONTE,
  };
}
