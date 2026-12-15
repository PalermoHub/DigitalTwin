import { quotaTerrarium } from '../core/strati-3d-terreno.js';

// Quote del terreno (DTM dell'app: tile Terrarium) lungo i tracciati della simulazione. Il DOM serve solo alla lettura predefinita di una tessera:
// il resto è puro e si prova con una `leggi` finta.

// Tessera XYZ (Web Mercator) che contiene il punto e posizione dentro la tessera, in [0, 1).
export function puntoATessera(lng, lat, z) {
  const n = 2 ** z, r = lat * Math.PI / 180;
  const x = (lng + 180) / 360 * n;
  const y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n;
  return { x: Math.floor(x), y: Math.floor(y), fx: x - Math.floor(x), fy: y - Math.floor(y) };
}

// Quota bilineare sulla griglia `h` (lato × lato pixel); `fx`, `fy` in [0, 1] sono limitati al bordo.
export function quotaInTessera(h, lato, fx, fy) {
  const gx = Math.min(1, Math.max(0, fx)) * (lato - 1), gy = Math.min(1, Math.max(0, fy)) * (lato - 1);
  const x0 = Math.floor(gx), y0 = Math.floor(gy), x1 = Math.min(lato - 1, x0 + 1), y1 = Math.min(lato - 1, y0 + 1);
  const u = gx - x0, v = gy - y0;
  const a = h[y0 * lato + x0], b = h[y0 * lato + x1], c = h[y1 * lato + x0], d = h[y1 * lato + x1];
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

// Lettura predefinita di una tessera Terrarium: { h: quote in m, lato }.
export async function leggiTessera(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  const bmp = await createImageBitmap(await r.blob());
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const h = new Float32Array(c.width * c.height);
  for (let i = 0; i < h.length; i++) h[i] = quotaTerrarium(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
  return { h, lato: c.width };
}

// Una quota (m) per vertice di `coord` ([[lng, lat], ...]). `urlTessera` contiene {z}/{x}/{y}. Ogni tessera si legge una sola volta;
// una tessera che non si legge dà NaN, sostituito dall'ultima quota valida (0 se è il primo vertice).
export async function quoteTracciato(coord, urlTessera, z = 14, leggi = leggiTessera) {
  const punti = coord.map(([lng, lat]) => puntoATessera(lng, lat, z));
  const url = p => urlTessera.replace('{z}', z).replace('{x}', p.x).replace('{y}', p.y);
  const tessere = new Map();
  for (const p of punti) {
    const u = url(p);
    if (!tessere.has(u)) tessere.set(u, leggi(u).catch(() => null));
  }
  const lette = new Map(await Promise.all([...tessere].map(async ([u, pr]) => [u, await pr])));
  let ultima = 0;
  return punti.map(p => {
    const t = lette.get(url(p));
    const q = t ? quotaInTessera(t.h, t.lato, p.fx, p.fy) : NaN;
    if (Number.isFinite(q)) ultima = q;
    return Number.isFinite(q) ? q : ultima;
  });
}
