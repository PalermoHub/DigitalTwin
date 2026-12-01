// js/core/tabella/colora.js
// Colori dei risultati della tabella «Edifici e collegamenti» sui volumi 3D. Funzioni pure: nessun DOM e nessuna mappa.

export const COLONNE_SCALA = ['altezza', 'area_mq', 'n_civici', 'n_particelle', 'n_vincoli'];
export const COLORE_UNICO = '#d7301f';
export const COLORI_SCALA = ['#fde725', '#5ec962', '#21918c', '#3b528b', '#440154'];
export const COLORE_SENZA_VALORE = '#8a8f96';

// Numero di una cella; null se è vuota o non numerica. Lo zero resta un valore (0).
const numero = v => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// fid numerici dalle proprietà (non dalla chiave, che normalizza rende testo «edifici:7»).
export function fidDi(righe) {
  return righe.map(r => r.proprieta?.fid);
}

// Classi della scala: con al più 5 valori distinti una classe per valore; oltre, classi per quantili con le soglie uguali
// unite (i valori uguali restano sempre nella stessa classe).
function classi(valori) {
  const ordinati = [...valori].sort((a, b) => a - b);
  const n = ordinati.length;
  let confini;
  if (new Set(ordinati).size <= COLORI_SCALA.length) {
    const perValore = new Map();
    for (const v of ordinati) perValore.set(v, (perValore.get(v) ?? 0) + 1);
    confini = [...perValore].map(([v, conto]) => ({ da: v, a: v, n: conto }));
  } else {
    const k = COLORI_SCALA.length;
    // soglie dei quantili: il primo valore di ogni gruppo successivo; le soglie uguali si uniscono
    const soglie = [];
    for (let j = 1; j < k; j++) {
      const t = ordinati[Math.floor((j * n) / k)];
      if (soglie.at(-1) !== t) soglie.push(t);
    }
    const indice = v => soglie.reduce((acc, t) => acc + (v >= t ? 1 : 0), 0);
    confini = [];
    let i = 0;
    while (i < n) {
      const cl = indice(ordinati[i]);
      let fine = i;
      while (fine + 1 < n && indice(ordinati[fine + 1]) === cl) fine++;
      confini.push({ da: ordinati[i], a: ordinati[fine], n: fine - i + 1 });
      i = fine + 1;
    }
  }
  // indice della classe di un valore (ricerca lineare: al più 5 classi)
  const indiceDi = v => confini.findIndex(c => v >= c.da && v <= c.a);
  return { confini, indiceDi };
}

// Colori per riga: `campo` nullo = un colore unico; altrimenti la scala (fino a 5 classi) e il grigio «senza valore».
// `perFid` copre tutte le righe; `legenda` ha colore, minimo e massimo effettivi e conteggio di ogni classe.
export function coloriRisultati(righe, campo) {
  if (!righe.length) return { perFid: new Map(), legenda: [], senzaValore: 0 };
  if (campo == null) {
    const perFid = new Map(righe.map(r => [r.proprieta?.fid, COLORE_UNICO]));
    return { perFid, legenda: [{ colore: COLORE_UNICO, da: null, a: null, n: righe.length }], senzaValore: 0 };
  }
  const perFid = new Map();
  const presenti = []; // { fid, valore }
  let senzaValore = 0;
  for (const r of righe) {
    const fid = r.proprieta?.fid;
    const valore = numero(r.proprieta?.[campo]);
    if (valore == null) { perFid.set(fid, COLORE_SENZA_VALORE); senzaValore++; continue; }
    presenti.push({ fid, valore });
  }
  const { confini, indiceDi } = classi(presenti.map(v => v.valore));
  for (const { fid, valore } of presenti) perFid.set(fid, COLORI_SCALA[indiceDi(valore)]);
  return {
    perFid,
    legenda: confini.map((c, i) => ({ colore: COLORI_SCALA[i], da: c.da, a: c.a, n: c.n })),
    senzaValore,
  };
}
