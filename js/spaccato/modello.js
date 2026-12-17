// Spaccato 3D, parte pura: cerchio, metri locali attorno al centro e raggruppamento dei frammenti dei tile.
// Niente DOM né MapLibre (vedi tests/js/spaccato.test.mjs).

export const RAGGIO = { min: 50, max: 1000, iniziale: 250 };
const M_PER_GRADO = 111320; // come in core/cerchio-raggio.js
const CIRCONFERENZA = 40075016.686;

export function limitaRaggio(n) {
  const v = Number(n);
  return Number.isFinite(v) ? Math.min(RAGGIO.max, Math.max(RAGGIO.min, v)) : RAGGIO.iniziale;
}

const scalaX = lat => M_PER_GRADO * Math.cos(lat * Math.PI / 180);
// x verso est, y verso nord, in metri dal centro
export const inMetri = ([lng, lat], c) => [(lng - c.lng) * scalaX(c.lat), (lat - c.lat) * M_PER_GRADO];
export const daMetri = ([x, y], c) => ({ lng: c.lng + x / scalaX(c.lat), lat: c.lat + y / M_PER_GRADO });

// zoom MapLibre (tile da 512) al quale il diametro del cerchio occupa `latoPx` pixel
export const zoomPer = (lat, raggio, latoPx) =>
  Math.log2(CIRCONFERENZA * Math.cos(lat * Math.PI / 180) * latoPx / (512 * 2 * raggio));

export function riquadro(centro, raggio) {
  const so = daMetri([-raggio, -raggio], centro), ne = daMetri([raggio, raggio], centro);
  return [[so.lng, so.lat], [ne.lng, ne.lat]];
}

const perFid = f => f.properties?.fid ?? f.id;
// `livelli`: layer della mappa fotografati per il disco; `livelliDati`: source-layer da cui vengono gli elementi.
// L'id è quello dello strato nel pannello della mappa: la scheda lo usa per scegliere il tab.
export const STRATI = [
  { id: 'prg', mostraDati: true, nome: 'spaccato.strato.prg', livelli: ['prg-zto', 'prg-ppe'], sorgente: 'prg', livelliDati: ['zto', 'ns', 'cs'], chiave: perFid },
  { id: 'vincoli', mostraDati: true, colore: 0x6741d9, nome: 'spaccato.strato.vincoli', livelli: ['prg-va', 'prg-vl'], sorgente: 'prg', livelliDati: ['va', 'vl'], chiave: perFid },
  { id: 'catasto', nome: 'spaccato.strato.catasto', livelli: ['catasto', 'catasto-etichette'], sorgente: 'catasto', livelliDati: ['particelle'],
    chiave: f => (f.properties?.Foglio != null && f.properties?.Paricella != null ? `${f.properties.Foglio}/${f.properties.Paricella}` : perFid(f)) },
  { id: 'edificato', nome: 'spaccato.strato.edificato', livelli: ['edifici-2d'], sorgente: 'edificato', livelliDati: ['edificato'], chiave: perFid },
  { id: 'omi', nome: 'spaccato.strato.omi', livelli: ['omi', 'omi-line'], sorgente: 'omi', livelliDati: ['Zone_OMI_2025_II'], chiave: perFid },
  { id: 'immobili', nome: 'spaccato.strato.immobili', livelli: ['immobili'], sorgente: 'immobili', livelliDati: ['immobili_comunali_2024'], chiave: perFid },
];

// I tile tagliano le feature lungo un meridiano o un parallelo: quei tratti non sono confini veri.
export const suTaglio = ([ax, ay], [bx, by]) => Math.abs(ax - bx) < 1e-3 || Math.abs(ay - by) < 1e-3;

// Segmenti [[x, y], [x, y]] → triangoli (x, y, z) larghi `largo` metri sul piano: le linee da 1 px non si vedono.
export function nastro(segmenti, largo) {
  return segmenti.flatMap(([[ax, ay], [bx, by]]) => {
    const l = Math.hypot(bx - ax, by - ay);
    if (!l) return [];
    const nx = (ay - by) / l * largo / 2, ny = (bx - ax) / l * largo / 2;
    const a1 = [ax + nx, 0, -(ay + ny)], a2 = [ax - nx, 0, -(ay - ny)], b1 = [bx + nx, 0, -(by + ny)], b2 = [bx - nx, 0, -(by - ny)];
    return [a1, a2, b1, b1, a2, b2].flat();
  });
}

const TIPI = {
  Polygon: ['poligono', c => [c]], MultiPolygon: ['poligono', c => c],
  LineString: ['linea', c => [c]], MultiLineString: ['linea', c => c],
  Point: ['punto', c => [c]], MultiPoint: ['punto', c => c],
};

const anelli = parte => (parte.tipo === 'poligono' ? parte.coordinate : parte.tipo === 'linea' ? [parte.coordinate] : [[parte.coordinate]]);

// rettangolo d'ingombro di una parte: [x0, y0, x1, y1]
function ingombro(parte) {
  const r = [Infinity, Infinity, -Infinity, -Infinity];
  for (const anello of anelli(parte)) for (const [x, y] of anello) {
    r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], y); r[2] = Math.max(r[2], x); r[3] = Math.max(r[3], y);
  }
  return r;
}

// il cerchio (centrato nell'origine) tocca l'ingombro
const toccaCerchio = ([x0, y0, x1, y1], raggio) =>
  Math.hypot(Math.max(x0, 0, -x1), Math.max(y0, 0, -y1)) <= raggio;

// Feature dei tile (tagliate e ripetute) → elementi interi in metri, dal più grande al più piccolo.
export function elementi(features, { centro, raggio, chiave }) {
  const gruppi = new Map();
  for (const f of features) {
    const tipo = TIPI[f.geometry?.type];
    if (!tipo) continue;
    const [nome, dividi] = tipo;
    const converti = nome === 'poligono' ? p => p.map(a => a.map(c => inMetri(c, centro)))
      : nome === 'linea' ? p => p.map(c => inMetri(c, centro)) : p => inMetri(p, centro);
    const parti = dividi(f.geometry.coordinates)
      .map(p => ({ tipo: nome, coordinate: converti(p) }))
      .filter(p => toccaCerchio(ingombro(p), raggio));
    if (!parti.length) continue;
    const k = `${f.sourceLayer ?? ''}:${chiave(f) ?? JSON.stringify(f.geometry.coordinates)}`;
    if (!gruppi.has(k)) gruppi.set(k, { chiave: k, proprieta: f.properties ?? {}, parti: new Map() });
    for (const p of parti) gruppi.get(k).parti.set(JSON.stringify(p.coordinate), p); // tile sovrapposti: stessa parte una volta
  }
  const area = e => e.parti.reduce((s, p) => { const [x0, y0, x1, y1] = ingombro(p); return s + (x1 - x0) * (y1 - y0); }, 0);
  return [...gruppi.values()].map(g => ({ ...g, parti: [...g.parti.values()] }))
    .map(e => [area(e), e]).sort((a, b) => b[0] - a[0]).map(([, e]) => e);
}
