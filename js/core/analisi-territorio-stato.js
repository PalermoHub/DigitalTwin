// «Analizza il territorio»: stato della discesa circoscrizione > quartiere > UPL, senza mappa né DOM.
// Il livello '' è la radice (tutta Palermo); le chiavi sono quelle di gerarchia.js («Circ|Quartiere|UPL»).
import { GERARCHIA } from './gerarchia.js';
import { LIVELLI, nomeBreve } from './zone.js';
import { t } from './i18n.js';

const CAMPI = { circ: 'Circoscrizione', quart: 'Quartiere', upl: 'UPL' };

// Livello che si mostra scendendo da `livello` (null se non c'è altro da scendere).
export const livelloFigli = livello => (livello === '' ? LIVELLI[0] : LIVELLI[LIVELLI.indexOf(livello) + 1] ?? null);

// Chiavi delle zone figlie. Le UPL si riconoscono dal nome del quartiere e non dalla circoscrizione:
// «Oreto- Stazione» è un quartiere di III con una UPL che cade in II.
export function chiaviFigli(livello, chiave) {
  const figlio = livelloFigli(livello);
  if (!figlio) return [];
  const chiavi = Object.keys(GERARCHIA[figlio]);
  if (livello === '') return chiavi;
  if (figlio === 'upl') return chiavi.filter(k => k.split('|')[1] === chiave.split('|')[1]);
  return chiavi.filter(k => k.startsWith(`${chiave}|`));
}

// Briciole di pane dalla radice alla zona scelta.
export function percorso(livello, chiave) {
  const voci = [{ livello: '', chiave: '', etichetta: t('analisi.radice') }];
  const parti = chiave ? chiave.split('|') : [];
  for (let i = 0; i <= LIVELLI.indexOf(livello); i++) {
    const k = parti.slice(0, i + 1).join('|');
    voci.push({ livello: LIVELLI[i], chiave: k, etichetta: nomeBreve(LIVELLI[i], k) });
  }
  return voci;
}

// Chiave della zona dalle proprietà di una feature dei confini; '' se manca un nome.
export function chiaveDaProprieta(livello, props) {
  const nomi = LIVELLI.slice(0, LIVELLI.indexOf(livello) + 1).map(l => props?.[CAMPI[l]]);
  return nomi.every(Boolean) ? nomi.join('|') : '';
}
