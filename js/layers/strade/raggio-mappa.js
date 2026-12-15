// Livello mappa del tab «Raggio a piedi»: gli archi raggiunti colorati per tempo di arrivo e il marcatore dell'origine.
// Il clic sulla mappa vale solo quando il tab è aperto e aspetta un punto (`inAttesa`), come per il tab Percorso.
// Scale colore selezionabili, tutte dal vicino (chiaro) al limite del budget (scuro).
export const SCALE_RAGGIO = {
  blu: { nome: 'Blu', colori: ['#8fd3f4', '#66b3ea', '#3a90dc', '#1b6bc4', '#124a9c', '#0b2a6f'] },
  viridis: { nome: 'Viridis', colori: ['#bddf26', '#7ad151', '#22a884', '#2a788e', '#414487', '#440154'] },
  magma: { nome: 'Magma', colori: ['#fecf92', '#fd9567', '#f1605d', '#b73779', '#721f81', '#2d1160'] },
  verde: { nome: 'Verde', colori: ['#c6e86b', '#8ccf7f', '#52b36f', '#2a9460', '#17704f', '#0b4f3a'] },
  caldo: { nome: 'Caldo', colori: ['#f0b46a', '#ea9a45', '#e07a2f', '#c9502a', '#a6321f', '#7f1d1d'] },
};
export const SCALA_PREDEFINITA = 'blu';
// Confronto andata/ritorno: differenza (ritorno − andata) in minuti, divergente: blu = il ritorno è più rapido, rosso = più lento.
export const COLORI_ANDATA_RITORNO = ['#2c7fb8', '#7fb8d9', '#cfd8dc', '#fdcc8a', '#f07c4a', '#a6321f'];
export const SOGLIE_AR_MIN = [-3, -1, 1, 3, 6];
export const classeAR = d_min => { const i = SOGLIE_AR_MIN.findIndex(t => d_min < t); return i < 0 ? SOGLIE_AR_MIN.length : i; };
export const COLORI_RAGGIO = SCALE_RAGGIO[SCALA_PREDEFINITA].colori;
// Espressione MapLibre: classe `c` → colore della scala.
export const espressioneColore = col => ['step', ['get', 'c'], col[0], 1, col[1], 2, col[2], 3, col[3], 4, col[4], 5, col[5]];
const VUOTO = { type: 'FeatureCollection', features: [] };

// Classe 0..n-1 del tempo `t_s` rispetto al budget (funzione pura, testata).
export const classeMinuti = (t_s, budget_s, n = COLORI_RAGGIO.length) => Math.max(0, Math.min(n - 1, Math.floor(t_s / budget_s * n)));

// `classe(k, tu, tv)` sostituisce la classe dei minuti (serve al confronto andata/ritorno).
// Archi di `raggio()` → GeoJSON: una linea per arco, classe sul tempo medio dei due estremi (se uno solo è raggiunto, vale quello).
export function geoRaggio(g, archi, budget_s, classe = null) {
  const features = archi.map(([k, tu, tv]) => {
    const t = Number.isFinite(tu) && Number.isFinite(tv) ? (tu + tv) / 2 : Math.min(tu, tv), f = g.geom[k], coordinates = [];
    for (let i = 0; i < f.length; i += 2) coordinates.push([f[i], f[i + 1]]);
    return { type: 'Feature', properties: { c: classe ? classe(k, tu, tv) : classeMinuti(t, budget_s), k }, geometry: { type: 'LineString', coordinates } };
  });
  return { type: 'FeatureCollection', features };
}
