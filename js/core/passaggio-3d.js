// Il passaggio tra la mappa e lo Spaccato: lo stato di «Condividi» viaggia in sessionStorage, una chiave per l'andata e
// una per il ritorno. Solo funzioni pure: lo storage arriva da chi chiama (può mancare o rifiutare).
import { limitaRaggio, RAGGIO } from '../spaccato/modello.js';
import { PARAMETRO } from './condivisione-codec.js';

export const CHIAVI = { andata: 'dt-3d-andata', ritorno: 'dt-3d-ritorno', segno: 'dt-3d-torna' };

// Raggio del cerchio: metà del lato corto della vista (pixel CSS), arrotondato a 10 m.
export function raggioDaVista({ lat, zoom, larghezza, altezza }) {
  const metriPerPixel = 40075016.686 * Math.cos(lat * Math.PI / 180) / (512 * 2 ** zoom);
  const meta = Math.min(larghezza, altezza) / 2 * metriPerPixel;
  return { raggio: limitaRaggio(Math.round(meta / 10) * 10), ampia: meta > RAGGIO.max };
}

// Ciò che lo Spaccato applica: sfondo (la foto aerea), tema, ombre e inclinazione restano fuori.
export function perPila(stato) {
  const scelto = {};
  if (stato.c) scelto.c = [...stato.c.slice(0, 3), 0, 0];
  for (const k of ['a', 'o', 'z', 'l', 'i']) if (stato[k] !== undefined) scelto[k] = stato[k];
  return scelto;
}

function prendi(storage, chiave) {
  try {
    const grezzo = storage.getItem(chiave);
    storage.removeItem(chiave);
    return JSON.parse(grezzo);
  } catch { return null; }
}

export function salvaPassaggio(storage, stato, vista) {
  try {
    const { s: _preferenze, ...intero } = stato; // preferenze: nel localStorage comune, o nel link (vedi conLink)
    storage.setItem(CHIAVI.andata, JSON.stringify({ stato: perPila(stato), ...vista }));
    storage.setItem(CHIAVI.ritorno, JSON.stringify(intero));
    storage.removeItem(CHIAVI.segno);
    return true;
  } catch { return false; }
}

// Le preferenze di un link «Condividi» stanno in memoria, non nel localStorage: passando di pagina il `?v=` va con sé.
export function conLink(pagina, ricerca) {
  const v = new URLSearchParams(ricerca).get(PARAMETRO);
  return v ? `${pagina}?${PARAMETRO}=${encodeURIComponent(v)}` : pagina;
}

export const leggiAndata = storage => prendi(storage, CHIAVI.andata);

// Arrivo nello Spaccato: l'andata si legge una volta dallo storage e resta nella voce di cronologia insieme al ritorno,
// così ricaricando o tornando indietro non si perde. { passaggio, ritorno } oppure null.
export function leggiArrivo(storage, cronologia) {
  const passaggio = leggiAndata(storage);
  if (!passaggio) return cronologia?.state?.dt3d ?? null;
  let ritorno = null;
  try { ritorno = storage.getItem(CHIAVI.ritorno); } catch { /* storage bloccato */ }
  const arrivo = { passaggio, ritorno };
  try { cronologia.replaceState({ ...cronologia.state, dt3d: arrivo }, ''); } catch { /* cronologia non scrivibile */ }
  return arrivo;
}

// `ritorno`: la copia dell'arrivo, se la mappa ha già consumato la sua.
export function segnaRitorno(storage, ritorno) {
  try {
    if (ritorno && !storage.getItem(CHIAVI.ritorno)) storage.setItem(CHIAVI.ritorno, ritorno); storage.setItem(CHIAVI.segno, '1'); } catch { /* storage bloccato: la mappa riparte come sempre */ }
}

export function scartaRitorno(storage) {
  prendi(storage, CHIAVI.ritorno);
  prendi(storage, CHIAVI.segno);
}

export function leggiRitorno(storage, tipoNavigazione) {
  const segno = prendi(storage, CHIAVI.segno);
  const stato = prendi(storage, CHIAVI.ritorno);
  if (!stato || !(segno || tipoNavigazione === 'back_forward')) return null;
  delete stato.t; // il tema è quello scelto nel frattempo
  return stato;
}
