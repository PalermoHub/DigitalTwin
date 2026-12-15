// Filtro di zona sugli strati a punti: dati/territorio/zone-punti.json dice a quale UPL appartiene
// ogni punto di ogni strato; per la zona scelta (da core/zone.js) si ricavano gli id ammessi.
// Il file si carica alla prima zona scelta, non all'avvio; senza zona nessun filtro (null).
export const EVENTO = 'zona:cambio';
const PERCORSO = 'territorio/zone-punti.json';
const VUOTA = { livello: '', chiave: '' };

let dati = null;
let zonaCorrente = VUOTA;
let caricamento = null;
const ascoltatori = new Set();

// Somma il filtro di zona a quello proprio del layer (AND); null resta null.
export function combina(filtro, cond) {
  if (!cond) return filtro;
  if (!filtro) return cond;
  return ['all', ...(filtro[0] === 'all' ? filtro.slice(1) : [filtro]), cond];
}

function indiciDellaZona(mappa, zona) {
  const chiave = zona.chiave;
  const parti = chiave.split('|');
  const indici = [];
  for (let i = 0; i < mappa.upl.length; i++) {
    const p = mappa.upl[i].split('|');
    const dentro = zona.livello === 'circ' ? p[0] === chiave
      : zona.livello === 'quart' ? p[1] === parti[1]
      : zona.livello === 'upl' ? mappa.upl[i] === chiave
      : false;
    if (dentro) indici.push(String(i));
  }
  return indici;
}

// Versione pura (dati e zona passati a mano): Set<string> degli id ammessi, null se nessuna zona.
export function idAmmessiDa(mappa, strato, zona) {
  if (!zona?.livello || !zona?.chiave) return null;
  if (!mappa) return null; // non ancora caricato: si mostra tutto finché il file non arriva
  const perUpl = mappa.strati?.[strato];
  if (!perUpl) return new Set();
  const ids = new Set();
  for (const i of indiciDellaZona(mappa, zona)) {
    for (const id of perUpl[i] ?? []) ids.add(String(id));
  }
  return ids;
}

// Espressione sulla proprietà `campo` (nome del campo o espressione MapLibre già pronta, es. ['to-string', ['get','id']]).
export function condizioneDa(mappa, strato, zona, campo = 'id') {
  const ids = idAmmessiDa(mappa, strato, zona);
  if (!ids) return null;
  return ['in', typeof campo === 'string' ? ['get', campo] : campo, ['literal', [...ids]]];
}

// Per gli strati a tile che portano già nelle proprietà circoscrizione, quartiere e UPL (es. popolazione, sicurezza).
export function condizioneProprieta(zona, campi = { circ: 'Circoscrizione', quart: 'Quartiere', upl: 'UPL' }) {
  if (!zona?.livello || !zona?.chiave) return null;
  const [circ, quart, upl] = zona.chiave.split('|');
  if (zona.livello === 'circ') return ['==', ['get', campi.circ], circ];
  if (zona.livello === 'quart') return ['==', ['get', campi.quart], quart];
  if (zona.livello === 'upl') return ['==', ['get', campi.upl], upl];
  return null;
}

export const zonaAttuale = () => ({ ...zonaCorrente });
export const condizioneZona = (campi) => condizioneProprieta(zonaCorrente, campi);

export function idAmmessi(strato, zona = zonaCorrente) {
  return idAmmessiDa(dati, strato, zona);
}

export function condizione(strato, zona = zonaCorrente, campo = 'id') {
  return condizioneDa(dati, strato, zona, campo);
}

// Per i test: dati già caricati senza rete.
export function impostaDati(mappa) {
  dati = mappa;
}

export function suCambio(callback) {
  ascoltatori.add(callback);
  return () => ascoltatori.delete(callback);
}

async function carica() {
  if (dati) return dati;
  caricamento ??= (async () => {
    const { urlDati } = await import('./config.js'); // config.js legge window: import tardivo
    const r = await fetch(urlDati(PERCORSO));
    if (!r.ok) throw new Error('zone-punti');
    dati = await r.json();
    return dati;
  })().catch(e => { caricamento = null; throw e; });
  return caricamento;
}

function avvisa(zona) {
  for (const cb of ascoltatori) cb(zona);
  if (typeof document === 'undefined' || !document.dispatchEvent) return;
  const Evento = typeof CustomEvent === 'function' ? CustomEvent : null;
  if (Evento) document.dispatchEvent(new Evento(EVENTO, { detail: zona }));
}

// Chiamata da app.js a ogni cambio del filtro di zona (core/zone.js). Carica il file alla prima zona scelta
// e avvisa i layer con l'evento zona:cambio (anche dopo il caricamento, per applicare gli id appena arrivati).
export function impostaZona(zona) {
  const nuova = zona?.livello && zona?.chiave ? { livello: zona.livello, chiave: zona.chiave } : VUOTA;
  if (nuova.livello === zonaCorrente.livello && nuova.chiave === zonaCorrente.chiave) return;
  zonaCorrente = nuova;
  if (nuova.livello) {
    carica().then(() => { if (zonaCorrente.livello) avvisa({ ...zonaCorrente }); }).catch(() => { /* senza file restano i filtri dei layer */ });
  }
  avvisa(nuova);
}
