// Edifici della mappa (layer «Edifici») sovrapposti alla vista fotorealistica: volumi semitrasparenti colorati come nel 3D della mappa
// (colori per fid dei layer attivi) e selezione al clic. La parte pura (anelli, punto nell'anello) è testata a parte; la geometria usa THREE passato da fuori.

const ALTEZZA_IGNOTA_M = 6; // lo stesso valore del layer edifici-3d e delle ombre

export const altezzaEdificio = props => (Number(props?.altezza) > 0 ? Number(props.altezza) : ALTEZZA_IGNOTA_M);

export function areaAnello(a) {
  let s = 0;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++) s += a[j][0] * a[i][1] - a[i][0] * a[j][1];
  return Math.abs(s) / 2;
}

export function puntoInAnello(lng, lat, a) {
  let dentro = false;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
    if ((a[i][1] > lat) !== (a[j][1] > lat) && lng < (a[j][0] - a[i][0]) * (lat - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]) dentro = !dentro;
  }
  return dentro;
}

const apri = a => (a.length > 3 && a[0][0] === a[a.length - 1][0] && a[0][1] === a[a.length - 1][1] ? a.slice(0, -1) : a);

// Da features dei tile (spezzate ai bordi, presenti anche a più zoom) a un edificio per id: vince il pezzo più grande. Solo gli anelli esterni.
export function anelliEdifici(features) {
  const perId = new Map();
  for (const f of features) {
    const g = f.geometry;
    const poligoni = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
    const anelli = poligoni.map(p => apri(p[0] ?? [])).filter(a => a.length >= 3);
    const id = f.id ?? f.properties?.fid;
    if (!anelli.length || id == null) continue;
    const area = anelli.reduce((s, a) => s + areaAnello(a), 0);
    const prec = perId.get(id);
    if (!prec || area > prec.area) perId.set(id, { id, anelli, area, props: f.properties ?? {} });
  }
  return [...perId.values()];
}

export function edificioInPunto(edifici, lng, lat) {
  return edifici.find(e => e.anelli.some(a => puntoInAnello(lng, lat, a))) ?? null;
}

// Geometria unica (pareti + tetto) di edifici { anelli, props, colore }. quotaTerreno(lng, lat) → quota ellissoidica del suolo.
// Posizioni relative a `origine`: a 6,4 milioni di metri dal centro della Terra un float32 sbaglia di mezzo metro.
export function geometriaEdifici(THREE, voci, { ellissoide, origine, quotaTerreno }) {
  const pos = [], col = [];
  const P = new THREE.Vector3(), c = new THREE.Color();
  const punto = (lng, lat, h) => {
    ellissoide.getCartographicToPosition(lat * Math.PI / 180, lng * Math.PI / 180, h, P).sub(origine);
    return [P.x, P.y, P.z];
  };
  for (const v of voci) {
    c.set(v.colore);
    for (const a of v.anelli) {
      const lng0 = a[0][0], lat0 = a[0][1];
      const base = quotaTerreno(lng0, lat0) - 1;
      const cima = base + 1 + altezzaEdificio(v.props);
      const basso = a.map(([lng, lat]) => punto(lng, lat, base));
      const alto = a.map(([lng, lat]) => punto(lng, lat, cima));
      const tri = (...p) => { for (const q of p) { pos.push(...q); col.push(c.r, c.g, c.b); } };
      for (let i = 0; i < a.length; i++) {
        const j = (i + 1) % a.length;
        tri(basso[i], basso[j], alto[j], basso[i], alto[j], alto[i]);
      }
      const k = Math.cos(lat0 * Math.PI / 180);
      const contorno = a.map(([lng, lat]) => new THREE.Vector2((lng - lng0) * k * 111320, (lat - lat0) * 110540));
      for (const [x, y, z] of THREE.ShapeUtils.triangulateShape(contorno, [])) tri(alto[x], alto[y], alto[z]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
