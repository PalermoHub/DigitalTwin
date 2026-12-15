// Regole del «Catasto delle terre bruciate» (L. 353/2000, art. 10, c. 1, testo vigente dal 9/11/2021) e statistiche per i grafici.
// Porting da PalermoHub/catasto_terre_bruciate (js/regole.js, MIT). Le durate decorrono dalla data dell'incendio; se manca, dal 31 dicembre dell'annata.
// NON è una certificazione: il vincolo va confermato con il catasto incendi approvato dal Comune.
// In ordine di importanza per chi legge la scheda: prima il divieto di edificazione.
export const VINCOLI = [
  { id: 'edificazione', anni: 10, nome: 'Divieto di edificazione', su: 'boschi e pascoli' },
  { id: 'destinazione', anni: 15, nome: 'Destinazione d’uso non modificabile', su: 'boschi e pascoli' },
  { id: 'pascolo', anni: 10, nome: 'Divieto di pascolo e caccia', su: 'boschi' },
  { id: 'rimboschimento', anni: 5, nome: 'Divieto di rimboschimento con fondi pubblici', su: 'boschi e pascoli' },
  { id: 'sottobosco', anni: 3, nome: 'Divieto di raccolta dei prodotti del sottobosco', su: 'boschi' },
];
const DURATA = Object.fromEntries(VINCOLI.map(v => [v.id, v.anni]));

export const STATI = ['edificazione', 'destinazione', 'scaduto'];
export const COLORI = { edificazione: '#b02a1f', destinazione: '#e8590c', scaduto: '#adb5bd' };
export const COLORI_RICORRENZA = ['#ffd8a8', '#ffa94d', '#e8590c', '#7f1d0f']; // 1, 2, 3, 4+ anni distinti

/** Ultimo giorno del vincolo come AAAA-MM-GG (il 29 febbraio scivola al 1 marzo, come Date.UTC). */
export function scadenza(incendio, anni) {
  if (!incendio.data) return `${incendio.anno + anni}-12-31`;
  const [a, m, g] = incendio.data.split('-').map(Number);
  return new Date(Date.UTC(a + anni, m - 1, g)).toISOString().slice(0, 10);
}

export const avvenuto = (incendio, rif) => (incendio.data ? incendio.data <= rif : incendio.anno <= Number(rif.slice(0, 4)));
export const attivo = (incendio, anni, rif) => avvenuto(incendio, rif) && rif <= scadenza(incendio, anni);

/** voci = [[oid, mq, percentuale, bordo], …] → 'edificazione' | 'destinazione' | 'scaduto' | null alla data rif. */
export function stato(voci, incendi, rif) {
  let esito = null;
  for (const [oid] of voci) {
    const incendio = incendi[oid];
    if (!avvenuto(incendio, rif)) continue;
    if (attivo(incendio, DURATA.edificazione, rif)) return 'edificazione';
    if (attivo(incendio, DURATA.destinazione, rif)) esito = 'destinazione';
    else esito ??= 'scaduto';
  }
  return esito;
}

/** Striscia sottile in comune che non copre la particella: è solo un avviso, il vincolo conta come gli altri. */
export const diBordo = ([, , pct, sottile]) => Boolean(sottile) && pct < 99;

/** Anni distinti in cui la particella è stata percorsa dal fuoco fino a rif, in ordine. */
export function anniBruciati(voci, incendi, rif) {
  return [...new Set(voci.map(([oid]) => incendi[oid]).filter(i => avvenuto(i, rif)).map(i => i.anno))].sort((a, b) => a - b);
}

/** Data odierna (Europa/Roma) come AAAA-MM-GG e come intero AAAAMMGG (così sono scritte `ed` e `de` nei tile). */
export const oggi = (data = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(data);
export const intero = iso => Number(iso.replaceAll('-', ''));

// «G273_000100.1019» → foglio (0001, con allegato/sviluppo se diversi da 0) e particella
export function scomponi(rif) {
  const punto = rif.indexOf('.');
  return { foglio: rif.slice(4, punto).replace(/^_/, ''), particella: rif.slice(punto + 1) };
}
export function nomeFoglio(chiave) {
  const codice = chiave.slice(-6);
  const sezione = chiave.length > 6 ? `, sez. ${chiave[0]}` : '';
  const allegato = codice[4] === '0' ? '' : ` allegato ${codice[4]}`;
  const sviluppo = codice[5] === '0' ? '' : ` sviluppo ${codice[5]}`;
  return `${Number(codice.slice(0, 4))}${allegato}${sviluppo}${sezione}`;
}

const ha = mq => mq / 1e4;

/**
 * Cifre dei grafici a una data rif. `dati` = { particelle, incendi } (terre-bruciate.json).
 * Gli ettari sono la superficie della particella toccata dal fuoco (`bruciati`, m²), non quella dell'incendio.
 */
export function statistiche(dati, rif) {
  const perStato = Object.fromEntries(STATI.map(s => [s, { particelle: 0, ettari: 0 }]));
  const ricorrenza = [0, 0, 0, 0]; // ettari bruciati in 1, 2, 3, 4+ anni distinti
  const scadenze = {}; // anno di fine del divieto di edificazione → ettari
  const perAnno = {}; // anno dell'incendio → { ettari, incendi }
  for (const s of Object.values(dati.particelle)) {
    const st = stato(s.incendi, dati.incendi, rif);
    if (st) { perStato[st].particelle++; perStato[st].ettari += ha(s.bruciati); }
    const n = anniBruciati(s.incendi, dati.incendi, rif).length;
    if (n) ricorrenza[Math.min(n, 4) - 1] += ha(s.bruciati);
    if (st === 'edificazione') {
      const fine = Math.max(...s.incendi.filter(([o]) => attivo(dati.incendi[o], DURATA.edificazione, rif)).map(([o]) => Number(scadenza(dati.incendi[o], DURATA.edificazione).slice(0, 4))));
      scadenze[fine] = (scadenze[fine] ?? 0) + ha(s.bruciati);
    }
    for (const [oid, mq] of s.incendi) {
      const a = (perAnno[dati.incendi[oid].anno] ??= { ettari: 0, incendi: new Set() });
      a.ettari += ha(mq); a.incendi.add(oid);
    }
  }
  const mesi = Array(12).fill(0); // incendi per mese (solo quelli con data)
  const visti = new Set(Object.values(dati.particelle).flatMap(s => s.incendi.map(([o]) => o)));
  for (const oid of visti) { const d = dati.incendi[oid].data; if (d) mesi[Number(d.slice(5, 7)) - 1]++; }
  return {
    perStato, ricorrenza, mesi,
    scadenze: Object.entries(scadenze).map(([anno, ettari]) => ({ anno: Number(anno), ettari })).sort((a, b) => a.anno - b.anno),
    perAnno: Object.entries(perAnno).map(([anno, a]) => ({ anno: Number(anno), ettari: a.ettari, incendi: a.incendi.size })).sort((a, b) => a.anno - b.anno),
  };
}
