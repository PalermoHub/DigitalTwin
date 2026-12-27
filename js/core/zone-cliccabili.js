// «Selezione automatica del territorio»: i poligoni di circoscrizioni, quartieri e UPL si evidenziano al passaggio del mouse
// e il clic li sceglie come filtro di zona. Spento di default (il primo clic apre la scheda del luogo); la scelta resta in localStorage.
// Lo stato è uno solo: l'interruttore del tab Opzioni e quello del tab Filtri si allineano con EVENTO_ZONE.
import { t } from './i18n.js';

export const CHIAVE_ZONE = 'dt-zone-cliccabili';
export const EVENTO_ZONE = 'dt:zone-cliccabili'; // sul document a ogni cambio

let attivo = false;
export const zoneAttive = () => attivo;

export function caricaZone(storage = null) {
  let salvato = null;
  try { salvato = storage?.getItem(CHIAVE_ZONE); } catch { /* storage bloccato */ }
  attivo = salvato === '1'; // spento di default
  if (typeof document !== 'undefined') document.dispatchEvent(new Event(EVENTO_ZONE));
  return attivo;
}

export function impostaZone(v, storage = null) {
  attivo = Boolean(v);
  try { storage?.setItem(CHIAVE_ZONE, attivo ? '1' : '0'); } catch { /* storage bloccato: vale la sessione */ }
  document.dispatchEvent(new Event(EVENTO_ZONE));
  return attivo;
}

// Stessa forma degli altri interruttori del gruppo Overlay del tab Opzioni (`occhio` crea l'icona).
export function creaInterruttoreZone(occhio, storage = null) {
  const etichetta = document.createElement('label');
  etichetta.classList.add('strato', 'interruttore-tip');
  const casella = Object.assign(document.createElement('input'), { type: 'checkbox', id: 'interruttore-zone', checked: attivo });
  casella.dataset.filtro = 'zone'; // non è uno strato: non va nei conteggi degli strati accesi
  casella.addEventListener('change', () => impostaZone(casella.checked, storage));
  document.addEventListener(EVENTO_ZONE, () => { casella.checked = attivo; });
  etichetta.append(casella, occhio(), ' ', t('zone.interruttore'));
  return etichetta;
}

// Interruttore a pista del tab Filtri (`#zone-switch`): resta allineato a quello delle Opzioni.
export function collegaInterruttoreZone(bottone, storage = null) {
  const allinea = () => bottone.setAttribute('aria-checked', String(attivo));
  bottone.addEventListener('click', () => impostaZone(!attivo, storage));
  document.addEventListener(EVENTO_ZONE, allinea);
  allinea();
}
