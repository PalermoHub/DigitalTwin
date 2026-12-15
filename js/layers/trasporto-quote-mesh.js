// Quota dei mezzi sulla mesh dei tile 3D: nessun DOM, nessuna scena. La strada si campiona sulla mesh (raggi verticali) a passo fisso lungo ogni
// tracciato; il mezzo prende l'altezza dei campioni vicini. Così la quota segue la superficie che si vede, non il DTM.

export const PASSO_CAMPIONI_M = 15;
export const FINESTRA_SOTTO_M = 12; // quanto sotto la quota attesa si cerca la strada
export const FINESTRA_SOPRA_M = 12;

// Quote (m) delle superfici incontrate da un raggio verticale → quota della strada, o NaN se nessuna è plausibile.
// Su terra si prende la superficie più bassa entro la finestra attorno alla quota attesa: tetti, alberi e cavalcavia stanno più in alto.
// Su un ponte (la strada sta sopra il terreno) si prende la superficie più vicina alla quota attesa.
export function scegliQuota(quote, atteso, sulPonte = false) {
  const buone = quote.filter(q => Number.isFinite(q) && q >= atteso - FINESTRA_SOTTO_M && q <= atteso + FINESTRA_SOPRA_M);
  if (!buone.length) return NaN;
  if (sulPonte) return buone.reduce((m, q) => (Math.abs(q - atteso) < Math.abs(m - atteso) ? q : m));
  return Math.min(...buone);
}

// Punto [lng, lat] alla distanza `d` (m) lungo il tracciato (`cum` = distanze cumulate dei vertici di `coord`).
export function puntoSuTracciato(coord, cum, d) {
  const ultimo = cum.length - 1;
  if (d <= 0) return coord[0];
  if (d >= cum[ultimo]) return coord[ultimo];
  let i = 0;
  while (cum[i + 1] < d) i++;
  const u = (d - cum[i]) / ((cum[i + 1] - cum[i]) || 1);
  return [coord[i][0] + u * (coord[i + 1][0] - coord[i][0]), coord[i][1] + u * (coord[i + 1][1] - coord[i][1])];
}

const mediana = v => {
  const o = v.filter(Number.isFinite).sort((a, b) => a - b);
  if (!o.length) return NaN;
  return o.length % 2 ? o[o.length >> 1] : (o[o.length / 2 - 1] + o[o.length / 2]) / 2;
};

// Quota alla distanza `lungo` dai campioni `q` (uno ogni `passo` m, NaN = non misurato). Ogni campione si legge come mediana di sé e dei due
// vicini (un tetto o un albero isolato non sposta il mezzo); poi interpolazione lineare. Senza campioni vale `ripiego`.
export function quotaDaCampioni(q, lungo, passo, ripiego) {
  const n = q.length;
  if (!n) return ripiego;
  const x = Math.min(n - 1, Math.max(0, lungo / passo));
  const i0 = Math.floor(x), i1 = Math.min(n - 1, i0 + 1);
  const lisc = i => mediana([q[i - 1], q[i], q[i + 1]]);
  const a = lisc(i0), b = lisc(i1);
  if (Number.isFinite(a) && Number.isFinite(b)) return a + (b - a) * (x - i0);
  if (Number.isFinite(a)) return a;
  if (Number.isFinite(b)) return b;
  return ripiego;
}
