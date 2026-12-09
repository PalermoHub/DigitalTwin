// Profilo di quota dei tracciati della simulazione: nessun DOM, nessuna mappa. Il terreno (DTM) si lisca, poi i tratti in galleria o su ponte
// seguono la carreggiata (retta tra i due imbocchi) e non il terreno soprastante: così un mezzo in sottopasso non sale sulla collina.

// Media mobile sulle distanze: ogni vertice è la media dei vertici entro ±`raggio` metri lungo il tracciato (`cum` = distanze cumulate).
export function lisciaQuote(quote, cum, raggio) {
  return quote.map((_, i) => {
    let somma = 0, n = 0;
    for (let j = i; j >= 0 && cum[i] - cum[j] <= raggio; j--) { somma += quote[j]; n++; }
    for (let j = i + 1; j < quote.length && cum[j] - cum[i] <= raggio; j++) { somma += quote[j]; n++; }
    return somma / n;
  });
}

// Filtro mediano sulle distanze: toglie dal DTM i buchi (quota 0 dove manca il dato) e i picchi di pochi vertici, che porterebbero i mezzi
// sotto terra o in aria. Ogni vertice vale la mediana dei vertici entro ±`raggio` metri lungo il tracciato.
export function mediana(quote, cum, raggio) {
  return quote.map((_, i) => {
    const v = [];
    for (let j = i; j >= 0 && cum[i] - cum[j] <= raggio; j--) v.push(quote[j]);
    for (let j = i + 1; j < quote.length && cum[j] - cum[i] <= raggio; j++) v.push(quote[j]);
    v.sort((a, b) => a - b);
    return v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
  });
}
export const RAGGIO_MEDIANA_M = 60;

// In galleria il mezzo scende sotto la superficie (a piena profondità dopo RAMPA_GALLERIA_M dall'imbocco): sotto la città la galleria è poco
// profonda e, senza questa discesa, la retta tra gli imbocchi resterebbe a livello strada e il treno si vedrebbe sopra la mesh.
export const PROFONDITA_GALLERIA_M = 6;
export const RAMPA_GALLERIA_M = 40;

const piuVicino = (cum, d) => cum.reduce((m, c, i) => (Math.abs(c - d) < Math.abs(cum[m] - d) ? i : m), 0);

// Una quota (m) per vertice: terreno lisciato (30 m), poi i tratti `{ da, a, tipo }` (m dall'inizio) interpolati tra la quota dei due vertici
// più vicini a `da` e ad `a` (in galleria con la discesa sotto la superficie). Si applicano in ordine di `da`; il successivo parte dalla quota già modificata.
export function profiloQuote(quoteTerreno, cum, tratti) {
  const q = lisciaQuote(mediana(quoteTerreno, cum, RAGGIO_MEDIANA_M), cum, 30);
  for (const t of [...tratti].filter(t => t.da < t.a).sort((x, y) => x.da - y.da)) {
    const i0 = piuVicino(cum, t.da), i1 = piuVicino(cum, t.a);
    if (i1 <= i0) continue;
    const q0 = q[i0], q1 = q[i1], len = cum[i1] - cum[i0];
    for (let j = i0 + 1; j < i1; j++) {
      q[j] = q0 + (q1 - q0) * (cum[j] - cum[i0]) / len;
      if (t.tipo === 'galleria') q[j] -= PROFONDITA_GALLERIA_M * Math.min(1, Math.min(cum[j] - cum[i0], cum[i1] - cum[j]) / RAMPA_GALLERIA_M);
    }
  }
  return q;
}

// Quota alla distanza `lungo` (m): interpolazione lineare; fuori dal tracciato vale il primo o l'ultimo valore.
export function quotaAllaDistanza(cum, quote, lungo) {
  if (lungo <= cum[0]) return quote[0];
  const ultimo = cum.length - 1;
  if (lungo >= cum[ultimo]) return quote[ultimo];
  let i = 0;
  while (cum[i + 1] < lungo) i++;
  const u = (lungo - cum[i]) / (cum[i + 1] - cum[i]);
  return quote[i] + u * (quote[i + 1] - quote[i]);
}
