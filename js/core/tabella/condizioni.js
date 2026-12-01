// Condizioni sulle colonne della tabella, tutte insieme (E). Funzioni pure: nessun DOM e nessuna mappa.

import { cella } from './modello.js';

export const OPERATORI = ['uguale', 'diverso', 'contiene', 'voce', 'maggiore', 'minore', 'vuoto', 'nonVuoto'];

// Numero da una cella o da un valore digitato: la virgola decimale vale come il punto. null se non è un numero.
function numero(v) {
  const s = cella(v).replace(',', '.').trim();
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const vuota = v => cella(v).trim() === '';
const testo = v => cella(v).trim().toLowerCase();

// Le voci di un elenco: la cella si divide su «;» e ogni voce perde gli spazi attorno.
const voci = v => cella(v).split(';').map(p => p.trim().toLowerCase());

// Una condizione diventa una prova sulla riga; null se è incompleta e va ignorata.
function prova({ campo, op, valore } = {}) {
  if (typeof campo !== 'string' || campo === '') return null;
  if (op === 'vuoto') return r => vuota(r.proprieta?.[campo]);
  if (op === 'nonVuoto') return r => !vuota(r.proprieta?.[campo]);
  if (!OPERATORI.includes(op)) return null; // operatore ignoto: meglio non filtrare che svuotare la tabella
  const cercato = cella(valore).trim();
  if (cercato === '') return null; // valore mancante: condizione incompleta
  if (op === 'voce') {
    const v = cercato.toLowerCase();
    return r => voci(r.proprieta?.[campo]).includes(v);
  }
  if (op === 'contiene') {
    const v = cercato.toLowerCase();
    return r => testo(r.proprieta?.[campo]).includes(v);
  }
  if (op === 'maggiore' || op === 'minore') {
    const soglia = numero(cercato);
    if (soglia == null) return null; // «abc» su una colonna numerica: condizione incompleta
    return r => {
      const n = numero(r.proprieta?.[campo]);
      return n != null && (op === 'maggiore' ? n > soglia : n < soglia); // il vuoto non è zero
    };
  }
  // uguale e diverso: come numeri quando lo sono entrambi i lati, altrimenti come testo senza maiuscole.
  const soglia = numero(cercato);
  const uguale = r => {
    const x = r.proprieta?.[campo];
    const n = numero(x);
    if (n != null && soglia != null) return n === soglia;
    return testo(x) === testo(cercato);
  };
  return op === 'uguale' ? uguale : r => !uguale(r); // diverso comprende anche le celle vuote
}

// Condizioni in sequenza: la riga resta se le soddisfa tutte. Senza condizioni attive tornano le stesse righe.
export function applicaCondizioni(righe, condizioni) {
  const prove = (Array.isArray(condizioni) ? condizioni : []).map(prova).filter(Boolean);
  if (!prove.length) return righe;
  return righe.filter(r => prove.every(f => f(r)));
}
