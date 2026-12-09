import { quotaAllaDistanza } from './trasporto-quote.js';

// Posizione 3D dei mezzi per la vista fotorealistica: nessun DOM, nessuna libreria 3D. Le feature sono quelle di `mezziAl`
// (js/layers/trasporto-simulazione.js); la quota viene dal profilo del tracciato, mai dalla mesh di Google.

// Inclinazione (radianti, positiva in salita) del tracciato alla distanza `lungo`, dalla pendenza su ±5 m.
export function inclinazione(cum, quote, lungo) {
  const limita = d => Math.min(cum[cum.length - 1], Math.max(cum[0], d));
  const a = limita(lungo - 5), b = limita(lungo + 5);
  if (b - a <= 0) return 0;
  return Math.atan((quotaAllaDistanza(cum, quote, b) - quotaAllaDistanza(cum, quote, a)) / (b - a));
}

// `profili`: Map "route_id|direzione" → { cum, quote }. `offsetM` si somma alla quota (differenza tra il livello del DTM e l'ellissoide della mesh).
// I mezzi senza profilo (corse senza tracciato) si scartano, come nella simulazione 2D.
export function mezziInScena(mezzi, profili, offsetM) {
  const scena = [];
  for (const f of mezzi) {
    const p = f.properties;
    const profilo = profili.get(`${p.rotta}|${p.direzione}`);
    if (!profilo || p.lungo == null) continue;
    scena.push({
      lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
      quotaM: quotaAllaDistanza(profilo.cum, profilo.quote, p.lungo) + offsetM,
      inclinazione: inclinazione(profilo.cum, profilo.quote, p.lungo),
      bearing: p.bearing, tipo: p.tipo, colore: p.colore, numero: p.numero,
    });
  }
  return scena;
}
