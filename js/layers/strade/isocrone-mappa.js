// Livello mappa della tab «A piedi»: la rete a piedi colorata per minuti di cammino dal servizio più vicino (isocrone) e i punti dei servizi.
// Dati: data/isocrone_rete.json e data/isocrone_servizi.json (scripts/isocrone.py). Classe 0..3 = entro 5 / 10 / 15 minuti / oltre; 4 = chiuso al mezzo.
export const COLORI_CLASSE = ['#1b7837', '#7fbf7b', '#f1b947', '#c0392b', '#4b5563'];   // 4 = tratto non percorribile col mezzo scelto (scala, pendenza oltre il limite)
export const COLORE_PERSO = '#d6246e';
export const COLORI_SERVIZIO = { fermata: '#1d4e89', scuola: '#8e44ad', ps: '#e63946', uffici: '#e08a00', monumenti: '#7a4a21' };

// Una forma per servizio, uguale sulla mappa e in legenda: così fermate, uffici, monumenti ecc. non si confondono (anche in bianco e nero).
export const FORME = { fermata: 'cerchio', scuola: 'quadrato', ps: 'croce', uffici: 'triangolo', monumenti: 'rombo' };
const POLIGONI = {
  quadrato: [[0.12, 0.12], [0.88, 0.12], [0.88, 0.88], [0.12, 0.88]],
  triangolo: [[0.5, 0.06], [0.96, 0.9], [0.04, 0.9]],
  rombo: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
  croce: [[0.35, 0], [0.65, 0], [0.65, 0.35], [1, 0.35], [1, 0.65], [0.65, 0.65], [0.65, 1], [0.35, 1], [0.35, 0.65], [0, 0.65], [0, 0.35], [0.35, 0.35]],
};
export const poligono = forma => POLIGONI[forma] || null;      // null = cerchio
// Stessa forma in CSS (legenda): clip-path, o nessun ritaglio per il cerchio.
export const clipPath = forma => { const p = poligono(forma); return p ? `polygon(${p.map(([x, y]) => `${Math.round(x * 100)}% ${Math.round(y * 100)}%`).join(',')})` : ''; };
const PIXEL = { fermata: 22, scuola: 36, monumenti: 38, uffici: 44, ps: 56 };   // i servizi rari sono più grandi

// Disegna l'icona di un servizio (solo nel browser) con un bordo bianco che la stacca dalla mappa.
export function disegnaIcona(cat, colore) {
  const px = PIXEL[cat], c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d'), m = 4, l = px - 2 * m, forma = FORME[cat], pol = poligono(forma);
  g.beginPath();
  if (pol) pol.forEach(([x, y], i) => (i ? g.lineTo(m + x * l, m + y * l) : g.moveTo(m + x * l, m + y * l)));
  else g.arc(px / 2, px / 2, l / 2, 0, 2 * Math.PI);
  g.closePath(); g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = colore; g.fill();
  return g.getImageData(0, 0, px, px);
}

// Un tratto per ogni elemento di `rete.tratti`; cc = classe con la pendenza (verso più lento), cp = classe a piano.
export function tratti(rete, cat, mezzo = 'piedi') {
  const c = (mezzo === 'piedi' || !rete.profili?.[mezzo] ? rete.classi : rete.profili[mezzo].classi)[cat];
  return { type: 'FeatureCollection', features: rete.tratti.map((t, i) => {
    const coord = []; for (let k = 0; k < t.length; k += 2) coord.push([t[k], t[k + 1]]);
    return { type: 'Feature', properties: { cc: +c.c[i], cp: +c.p[i] }, geometry: { type: 'LineString', coordinates: coord } };
  }) };
}

// Ogni servizio è [lon, lat, nome, tipo, dove]: tipo = cos'è, dove = indirizzo / linee e quartiere.
export function servizi(srv) {
  return { type: 'FeatureCollection', features: Object.entries(srv).flatMap(([cat, v]) => v.map(([lon, lat, nome, tipo, dove]) => (
    { type: 'Feature', properties: { cat, nome, tipo: tipo || '', dove: dove || '' }, geometry: { type: 'Point', coordinates: [lon, lat] } }))) };
}

// Righe del tooltip: titolo in grassetto, poi cos'è e dove si trova (le righe vuote non compaiono).
export function schedaServizio(p) {
  return { titolo: p.nome || 'Senza nome', righe: [p.tipo, p.dove].filter(Boolean) };
}

// vista: 'p' = a piano, 'c' = con la pendenza, 'x' = solo i tratti che con la pendenza escono dalla soglia (k = indice della soglia)
export function stile(vista, k) {
  const colore = prop => ['match', ['get', prop], 0, COLORI_CLASSE[0], 1, COLORI_CLASSE[1], 2, COLORI_CLASSE[2], 4, COLORI_CLASSE[4], COLORI_CLASSE[3]];
  return {
    colore: vista === 'x' ? '#cfd3da' : colore(vista === 'p' ? 'cp' : 'cc'),
    perso: ['all', ['<=', ['get', 'cp'], k], ['>', ['get', 'cc'], k]],
    mostraPerso: vista === 'x',
  };
}
