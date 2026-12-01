// Collegamenti dell'edificio nella scheda: particelle catastali, civici, zonizzazione del PRG 2004, vincoli, zone OMI
// e sezione di censimento sovrapposti all'impronta. Il record arriva dai blocchi del grafo spaziale
// (dati/grafo/edifici/<fid % blocchi>.json, prodotto da scripts/grafo/esporta.py): qui c'è solo il modello puro,
// il caricamento del blocco e l'aggancio alla scheda stanno in js/layers/edifici.js.
import { t, tl } from '../core/i18n.js';

export const MASSIMO = 8;

// Blocco che contiene l'edificio, con la stessa formula di scripts/grafo/esporta.py.
export const urlBlocco = (fid, blocchi) => `grafo/edifici/${Number(fid) % Number(blocchi)}.json`;

const NOTA = 'Collegamenti calcolati per sovrapposizione geometrica: sono informativi, senza valore legale.';

const riga = (etichetta, valore) => ({ etichetta: tl(etichetta), valore });

// Al massimo MASSIMO voci, poi quante restano: «… · +3». Il conteggio riguarda solo le voci omesse.
function elenco(voci, testo) {
  const mostrate = voci.slice(0, MASSIMO).map(testo);
  const resto = voci.length - mostrate.length;
  if (resto > 0) mostrate.push(t('collegamenti.altri', { n: resto }));
  return mostrate.join(' · ');
}

const particella = ([foglio, numero]) => t('collegamenti.particella', { foglio, particella: numero });

// Civico dentro l'impronta (0 m) o appena fuori: in quel caso i metri dall'edificio dicono quanto è vicino.
const civico = ([od, numero, esponente, metri]) => {
  const m = Math.round(Number(metri) || 0);
  return `${od} ${numero}${esponente ? `/${esponente}` : ''}${m > 0 ? ` ${t('collegamenti.vicino', { m })}` : ''}`;
};

// Zonizzazione, vincoli, OMI e sezione: il primo elemento della lista è il principale.
const principale = voci => (Array.isArray(voci) && voci[0]?.[0] ? String(voci[0][0]) : '');

export function voceCollegamenti(record) {
  if (!record) return null;
  const righe = [];
  if (Array.isArray(record.pa) && record.pa.length) righe.push(riga('Particelle catastali', elenco(record.pa, particella)));
  if (Array.isArray(record.cv) && record.cv.length) righe.push(riga('Numeri civici', elenco(record.cv, civico)));
  for (const [etichetta, voci] of [['Zone PRG', record.zto], ['Netto storico', record.ns], ['Vincoli', record.va], ['Zona OMI', record.omi], ['Sezione di censimento', record.sz]]) {
    const valore = principale(voci);
    if (valore) righe.push(riga(etichetta, valore));
  }
  if (!righe.length) return null;
  return {
    chiave: 'collegamenti', peso: 31, titolo: tl('Collegamenti'), icona: 'edificio', strato: 'edificato',
    gruppi: [{ righe }], nota: tl(NOTA),
  };
}

// Cache dei caricamenti riusciti, legata alla funzione `leggi` (WeakMap): meta.json e i blocchi si leggono una volta sola,
// gli errori non si mettono in cache così il clic successivo riprova. Edificio assente, rete caduta e blocco 404 -> [].
const cachePerLettore = new WeakMap();

export async function caricaCollegamenti(fid, leggi) {
  try {
    let cache = cachePerLettore.get(leggi);
    if (!cache) { cache = new Map(); cachePerLettore.set(leggi, cache); }
    let meta = cache.get('grafo/meta.json');
    if (!meta) {
      meta = await leggi('grafo/meta.json');
      cache.set('grafo/meta.json', meta);
    }
    const blocchi = Number(meta?.blocchi);
    if (!Number.isFinite(blocchi)) return [];
    const rel = urlBlocco(fid, blocchi);
    let blocco = cache.get(rel);
    if (!blocco) {
      blocco = await leggi(rel);
      cache.set(rel, blocco);
    }
    const voce = voceCollegamenti(blocco?.[String(fid)]);
    return voce ? [voce] : [];
  } catch {
    return [];
  }
}
