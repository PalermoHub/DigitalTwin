// js/core/tabella/mappa.js
// Tutto ciò che la tabella chiede a MapLibre: leggere le feature, trovare le aree amministrative, evidenziare le righe.
import { normalizza } from './modello.js';
import { interseca } from './geom.js';

const STRATO_AREE = 'confini-upl-fill'; // ha le proprietà UPL, Quartiere e Circoscrizione (vedi js/layers/confini.js)
const CAMPO_AREA = { circoscrizione: 'Circoscrizione', quartiere: 'Quartiere', upl: 'UPL' };

// Layer aggiunti dall'utente (host «miei» e RNDT): `${id}-fill|line|pt`; il nome sta nei metadati dello strato.
const STRATO_ESTERNO = /^((?:miei|rndt)-.+)-(?:fill|line|pt)$/;
export function leggiEsterni(map) {
  const per = new Map();
  for (const l of map.getStyle?.()?.layers ?? []) {
    const m = STRATO_ESTERNO.exec(l.id);
    if (!m) continue;
    const e = per.get(m[1]) ?? { id: m[1], nome: l.metadata?.dtNome ?? m[1], strati: [] };
    e.strati.push(l.id);
    per.set(m[1], e);
  }
  return [...per.values()];
}

export function attiva(map, sorgente) {
  if (!sorgente.strati.every(id => map.getLayer(id))) return false;
  return sorgente.visibili.some(id => map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none');
}

// Sorgenti con `intera` (file in dati/): la tabella le elenca per intero, non solo ciò che è in vista.
// Il file si legge una volta; finché non è pronto la tabella è vuota e `caricaIntera` dice quando ridisegnare.
const intere = new Map(); // id sorgente -> { righe, colonne, carica } | Promise
export const haIntera = sorgente => Boolean(sorgente.intera);

const pronta = g => g != null && Array.isArray(g.righe);

// Una Feature Point [lon, lat] per riga, con una proprietà per nome di colonna: il formato a colonne della tabella degli edifici.
export function featureDaColonne({ colonne = [], righe = [] }) {
  const li = colonne.indexOf('lon');
  const la = colonne.indexOf('lat');
  return righe.map(r => {
    const properties = {};
    colonne.forEach((c, i) => { properties[c] = r[i]; });
    return { type: 'Feature', properties, geometry: { type: 'Point', coordinates: [r[li], r[la]] } };
  });
}

let contatoreCariche = 0; // cresce a ogni file intero letto: `firmaVista` lo usa al posto delle chiavi

function preparaIntera(sorgente, dati) {
  const colonne = Array.isArray(dati.colonne) ? dati.colonne.map(campo => ({ campo, visibile: true, esporta: true })) : null;
  let feature;
  if (Array.isArray(dati.righe)) feature = featureDaColonne(dati);
  else if (Array.isArray(dati.features)) feature = dati.features;
  else throw new Error(`Il file ${sorgente.intera} non contiene né «features» né «righe»`); // i18n-ok: la tabella mostra tabella.erroreCaricamento
  const righe = normalizza(sorgente.filtro ? feature.filter(f => sorgente.filtro(f.properties ?? {})) : feature, sorgente);
  contatoreCariche += 1;
  return { righe, colonne, carica: contatoreCariche };
}

export function caricaIntera(sorgente, leggi) {
  const gia = intere.get(sorgente.id);
  if (pronta(gia)) return Promise.resolve(false);
  if (gia) return gia.then(() => false);
  const promessa = Promise.resolve().then(() => leggi(sorgente.intera)).then(
    dati => { intere.set(sorgente.id, preparaIntera(sorgente, dati)); return true; },
    () => { intere.delete(sorgente.id); return false; }, // errore di rete: la prossima lettura riprova
  ).catch(err => { intere.delete(sorgente.id); throw err; }); // file malformato: promessa rifiutata
  intere.set(sorgente.id, promessa);
  return promessa;
}

export const interaPronta = sorgente => pronta(intere.get(sorgente.id));
export const caricaInteraN = sorgente => { const g = intere.get(sorgente.id); return pronta(g) ? g.carica : 0; };
export const colonneIntere = sorgente => { const g = intere.get(sorgente.id); return pronta(g) ? g.colonne : null; };

export function leggiVista(map, sorgente) {
  if (sorgente.intera) {
    const g = intere.get(sorgente.id);
    return pronta(g) ? g.righe : [];
  }
  let feature = [];
  try { feature = map.queryRenderedFeatures({ layers: sorgente.strati.filter(id => map.getLayer(id)) }); } catch { feature = []; }
  if (sorgente.filtro) feature = feature.filter(f => sorgente.filtro(f.properties ?? {}));
  return normalizza(feature, sorgente);
}

export const righeIn = (righe, poligoni) => righe.filter(r => r.geometrie.some(g => interseca(g, poligoni)));

// Un quartiere arriva a pezzi (tagliato dai tile): si prendono tutti i pezzi in vista con lo stesso valore del campo.
export function poligoniArea(map, punto, livello) {
  const campo = CAMPO_AREA[livello];
  if (!campo || !map.getLayer(STRATO_AREE)) return [];
  let sotto;
  let tutti;
  try {
    sotto = map.queryRenderedFeatures([punto.x, punto.y], { layers: [STRATO_AREE] })[0];
    tutti = map.queryRenderedFeatures({ layers: [STRATO_AREE] });
  } catch { return []; }
  const valore = sotto?.properties?.[campo];
  if (valore == null) return [];
  return tutti.filter(f => f.properties?.[campo] === valore).flatMap(f => {
    if (f.geometry.type === 'Polygon') return [f.geometry.coordinates];
    return f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [];
  });
}

const SORGENTE_SEL = 'tabella-sel';
const STRATI_SEL = ['tabella-sel-fill', 'tabella-sel-line', 'tabella-sel-punti'];
const vuota = { type: 'FeatureCollection', features: [] };

function assicuraStrati(map) {
  if (map.getSource(SORGENTE_SEL)) return;
  map.addSource(SORGENTE_SEL, { type: 'geojson', data: vuota });
  const colore = ['get', 'colore'];
  map.addLayer({ id: STRATI_SEL[0], type: 'fill', source: SORGENTE_SEL, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': colore, 'fill-opacity': 0.25 } });
  map.addLayer({ id: STRATI_SEL[1], type: 'line', source: SORGENTE_SEL, filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': colore, 'line-width': 3 } });
  map.addLayer({ id: STRATI_SEL[2], type: 'circle', source: SORGENTE_SEL, filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': colore, 'circle-opacity': 0.4, 'circle-radius': 9, 'circle-stroke-color': colore, 'circle-stroke-width': 3 } });
}

export function evidenziaRighe(map, righe, colore) {
  assicuraStrati(map);
  map.getSource(SORGENTE_SEL).setData({
    type: 'FeatureCollection',
    features: righe.flatMap(r => r.geometrie.map(g => ({ type: 'Feature', geometry: g, properties: { colore } }))),
  });
  for (const id of STRATI_SEL) map.moveLayer(id);
}

export function cancellaEvidenza(map) {
  if (map.getSource(SORGENTE_SEL)) map.getSource(SORGENTE_SEL).setData(vuota);
}

// Porta la mappa sulla riga: un punto si centra, il resto si inquadra.
export function vaiA(map, riga) {
  const coordinate = [];
  const raccogli = c => { if (typeof c[0] === 'number') coordinate.push(c); else c.forEach(raccogli); };
  for (const g of riga.geometrie) raccogli(g.coordinates ?? g.geometries?.map(x => x.coordinates) ?? []);
  if (!coordinate.length) return;
  const xs = coordinate.map(c => c[0]);
  const ys = coordinate.map(c => c[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (x0 === x1 && y0 === y1) map.easeTo({ center: [x0, y0], zoom: Math.max(map.getZoom(), 17) });
  else map.fitBounds([[x0, y0], [x1, y1]], { padding: 80, maxZoom: 18 });
}
