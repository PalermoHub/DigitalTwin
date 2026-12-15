// «Analizza il territorio»: stato della discesa circoscrizione > quartiere > UPL, senza mappa né DOM.
// Il livello '' è la radice (tutta Palermo); le chiavi sono quelle di gerarchia.js («Circ|Quartiere|UPL»).
import { GERARCHIA } from './gerarchia.js';
import { LIVELLI, nomeBreve } from './zone.js';
import { t } from './i18n.js';

const CAMPI = { circ: 'Circoscrizione', quart: 'Quartiere', upl: 'UPL' };

// Livello che si mostra scendendo da `livello` (null se non c'è altro da scendere).
export const livelloFigli = livello => (livello === '' ? LIVELLI[0] : LIVELLI[LIVELLI.indexOf(livello) + 1] ?? null);

// Le zone della mappa si evidenziano e si scelgono con il clic? Sì se è acceso «Analizza il territorio»
// oppure l'interruttore «Zone cliccabili» (acceso di default; la scelta resta in localStorage).
export const CHIAVE_ZONE = 'dt-zone-cliccabili';
export function zoneCliccabili() {
  if (typeof document === 'undefined') return true;
  const aria = id => document.getElementById(id)?.getAttribute('aria-checked');
  return aria('analisi-switch') === 'true' || aria('zone-switch') !== 'false';
}

// Livello su cui il clic sceglie una zona: il primo sotto `livello` il cui confine è acceso (null se non c'è).
export function livelloBersaglio(livello, visibile) {
  for (let f = livelloFigli(livello); f; f = livelloFigli(f)) if (visibile(f)) return f;
  return null;
}

// La zona (proprietà di una feature) sta dentro la zona scelta? Le UPL si riconoscono dal quartiere (vedi chiaviFigli).
export function dentroZona(livello, chiave, props) {
  if (livello === '') return true;
  const p = chiave.split('|');
  return livello === 'circ' ? props?.Circoscrizione === p[0] : props?.Quartiere === p[1];
}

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
