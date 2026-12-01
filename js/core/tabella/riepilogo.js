// Riepiloghi della tabella: raggruppa le righe per una colonna, conta e calcola. Funzioni pure: nessun DOM e nessuna mappa.

import { cella } from './modello.js';

// Numero da una cella: la virgola decimale vale come il punto. null se la cella è vuota o non è un numero.
function numero(v) {
  const s = cella(v).replace(',', '.').trim();
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// Voci di un elenco: la cella si divide su «;» e ripete una voce una volta sola. La cella vuota è un gruppo a sé.
function voci(v) {
  const t = cella(v).trim();
  if (t === '') return [''];
  const fuori = [];
  for (const pezzo of t.split(';')) {
    const s = pezzo.trim();
    if (s !== '' && !fuori.includes(s)) fuori.push(s);
  }
  return fuori.length ? fuori : [''];
}

// Risultato del calcolo: null quando il gruppo non ha valori (non zero).
function riassumi(valori, funzione) {
  if (!valori.length) return null;
  if (funzione === 'somma') return valori.reduce((a, b) => a + b, 0);
  if (funzione === 'media') return Math.round((valori.reduce((a, b) => a + b, 0) / valori.length) * 100) / 100;
  if (funzione === 'min') return valori.reduce((a, b) => Math.min(a, b));
  if (funzione === 'max') return valori.reduce((a, b) => Math.max(a, b));
  return null;
}

// Righe raggruppate: ogni gruppo ha la colonna `per`, il conteggio `righe` e, con `calcola`, `con_valore` e il risultato.
// Con `separa` una riga conta una volta in ogni voce della cella.
export function riepiloga(righe, { per, separa = false, calcola = null } = {}) {
  const gruppi = new Map();
  const valori = new Map(); // valori numerici del calcolo, per gruppo

  for (const r of righe) {
    const x = r.proprieta?.[per];
    const vociRiga = separa ? voci(x) : [cella(x)];
    const viste = new Set();
    for (const voce of vociRiga) {
      if (viste.has(voce)) continue; // voce ripetuta nella stessa cella: una volta sola
      viste.add(voce);
      let g = gruppi.get(voce);
      if (!g) {
        g = { chiave: `${per}:${voce}`, proprieta: { [per]: voce, righe: 0 }, geometrie: [] };
        gruppi.set(voce, g);
        if (calcola) valori.set(voce, []);
      }
      g.proprieta.righe += 1;
      if (calcola) {
        const n = numero(r.proprieta?.[calcola.campo]);
        if (n != null) valori.get(voce).push(n);
      }
    }
  }

  const out = [...gruppi.values()];
  if (calcola) {
    for (const g of out) {
      const ns = valori.get(g.proprieta[per]);
      g.proprieta.con_valore = ns.length;
      g.proprieta[`${calcola.funzione}_${calcola.campo}`] = riassumi(ns, calcola.funzione);
    }
  }

  // Più righe prima; a parità, il valore del gruppo come numero e senza maiuscole, il vuoto prima.
  const confronta = (a, b) => cella(a).localeCompare(cella(b), 'it', { numeric: true });
  return out.sort((a, b) => b.proprieta.righe - a.proprieta.righe || confronta(a.proprieta[per], b.proprieta[per]));
}
