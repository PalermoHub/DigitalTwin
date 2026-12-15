import { EDIFICATO_NEUTRAL } from './palette.js';

// Colora i volumi 3D esistenti (layer edifici-3d) invece di disegnarne altri sopra: un layer con poligoni di edifici
// registra {fid → colore}. fid è l'id del tile edificato (stesso valore di edificato.gpkg), si legge con ['id'].
const LAYER = 'edifici-3d';
const registro = new Map(); // chiave del layer -> Map(fid -> colore); l'ultimo registrato vince sui fid in comune
let base = EDIFICATO_NEUTRAL; // colore degli edifici non colorati dai layer: il neutro, o il tema per attributo del pannello Colori
let interrogazione = null; // Map(fid -> colore) o null: interrogazione esclusiva attiva (fuori dai risultati = EDIFICI_3D_CHIARO)

export function espressioneColori(reg, sotto = EDIFICATO_NEUTRAL) {
  const finale = new Map();
  for (const perFid of reg.values()) for (const [fid, colore] of perFid) finale.set(fid, colore);
  const perColore = new Map();
  for (const [fid, colore] of finale) {
    if (!perColore.has(colore)) perColore.set(colore, []);
    perColore.get(colore).push(fid);
  }
  if (!perColore.size) return sotto;
  return ['match', ['id'], ...[...perColore].flatMap(([colore, fids]) => [fids, colore]), sotto];
}

// perFid vuoto o nullo: il layer non colora più nulla (spento, categorie tutte spente).
export function coloraEdifici3d(map, chiave, perFid) {
  if (perFid?.size) registro.set(chiave, perFid);
  else registro.delete(chiave);
  versione++;
  ridisegnaSeLibera(map);
}

// Per chi disegna gli stessi colori altrove (vista fotorealistica): fid → colore dei layer attivi (o dell'interrogazione) e un contatore che cambia a ogni modifica.
let versione = 0;
export const versioneColori3d = () => versione;
export function coloriAttiviEdifici3d() {
  if (interrogazione !== null) return new Map(interrogazione);
  const finale = new Map();
  for (const perFid of registro.values()) for (const [fid, colore] of perFid) finale.set(fid, colore);
  return finale;
}

// Il neutro della palette (blu-grigio medio) confonde ombre e dettagli: sul volume 3D il fondo è un chiaro caldo. Il tema per attributo del pannello Colori resta com'è.
export const EDIFICI_3D_CHIARO = '#ece8df';
const sotto = () => (base === EDIFICATO_NEUTRAL ? EDIFICI_3D_CHIARO : base);
const ridisegna = map => {
  if (!map.getLayer(LAYER)) return;
  // durante l'interrogazione conta solo la Map dell'interrogazione: gli altri layer e il tema del pannello Colori sono sospesi
  const espressione = interrogazione !== null
    ? espressioneColori(new Map([['interrogazione', interrogazione]]), EDIFICI_3D_CHIARO)
    : espressioneColori(registro, sotto());
  map.setPaintProperty(LAYER, 'fill-extrusion-color', espressione);
};
// Si ridisegna solo senza interrogazione attiva: durante l'interrogazione gli altri layer non ridisegnano.
const ridisegnaSeLibera = map => { if (interrogazione === null) ridisegna(map); };

// Colore di fondo degli edifici (tema per attributo): sta sotto i layer, che lo coprono sui propri edifici. Nullo = neutro.
export function impostaBaseEdifici3d(map, espressione) {
  base = espressione ?? EDIFICATO_NEUTRAL;
  ridisegnaSeLibera(map);
}

// Interrogazione esclusiva della tabella: con una Map (anche vuota) gli edifici fuori dai risultati prendono
// EDIFICI_3D_CHIARO e i colori degli altri layer e il tema del pannello Colori restano sospesi. Con null tornano
// i colori registrati nel frattempo (anche se sono cambiati durante l'interrogazione).
export function interrogazioneEdifici3d(map, perFid) {
  if (interrogazione === perFid) return; // già in questo stato: niente setPaintProperty inutili
  interrogazione = perFid;
  versione++;
  ridisegna(map);
}

export const volumi3dAcceso = map => Boolean(map.getLayer(LAYER)) && map.getLayoutProperty(LAYER, 'visibility') === 'visible';

// Con i volumi 3D accesi i poligoni piatti col fid si nascondono: l'edificio è già colorato nel volume.
export const senzaVolume = filtro => (filtro ? ['all', filtro, ['!', ['has', 'fid']]] : ['!', ['has', 'fid']]);

// {fid dell'edificio → colore}: fidPerBene {id: [fid]}; si colorano solo le categorie accese e non gli id esclusi.
export function coloriPerFid(fidPerBene, categoriaDi, coloreDi, categorieAccese, esclusi = []) {
  const fuori = new Set(esclusi);
  const accese = new Set(categorieAccese);
  const perFid = new Map();
  for (const [id, fids] of Object.entries(fidPerBene)) {
    const cat = categoriaDi(id);
    if (fuori.has(id) || !accese.has(cat) || !coloreDi[cat]) continue;
    for (const fid of fids) perFid.set(fid, coloreDi[cat]);
  }
  return perFid;
}
