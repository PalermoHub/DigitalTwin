// Il link «Condividi» dello Spaccato: lo stato di `?v=` più l'area (`r` raggio del cerchio, `u` UPL composte), che il
// codec della mappa non porta. Funzioni pure.
import { limitaRaggio } from './modello.js';

export function parametriArea({ zone, raggio, upl }) {
  return new URLSearchParams(zone ? { u: upl.join('|') } : { r: String(raggio) });
}

export function leggiArea(ricerca) {
  const p = new URLSearchParams(ricerca);
  const r = Number(p.get('r') || NaN);
  return {
    presente: p.has('r') || p.has('u'), // un `?v=` della mappa, da solo, non è un link dello Spaccato
    raggio: Number.isFinite(r) ? limitaRaggio(r) : null,
    upl: (p.get('u') ?? '').split('|').filter(Boolean).slice(0, 100),
  };
}

export const daApplicare = (passaggio, statoLink) => passaggio?.stato ?? statoLink;
