// Nodi del grafo 3D della scheda: una scheda del luogo = un nodo figlio del suo tab.
// `aperto` = il tab di cui mostrare le schede (gli altri restano chiusi); senza, si mostrano tutte.
// Funzione pura (niente DOM): `tabDi(peso, chiave)` dice il tab, `colori` ne dà il colore.
// Riepiloghi e tendine ripetono le schede singole: nel grafo non servono.
const RIEPILOGO = /-(tendina|sintesi)$/;
export const MAX_PER_TAB = 6;

export function nodiSchede(sezioni, { tabDi, coloreTab, coloreCatasto, titoloCatasto, tradotto = x => x, altre = n => `altre ${n}`, massimo = MAX_PER_TAB, aperto }) {
  const nodi = [];
  const archi = [];
  const viste = new Set();
  const per = new Map(); // tab -> nodi mostrati; il resto va in un nodo «altre N»
  const eccesso = new Map();
  for (const s of sezioni) {
    if (RIEPILOGO.test(String(s.chiave))) continue;
    const tab = tabDi(+s.peso, s.chiave);
    if (aperto !== undefined && tab !== aperto) continue; // ramo chiuso: resta il solo nodo del tab
    const id = `sez:${tab}:${s.chiave}`;
    const catasto = s.chiave === 'particella';
    const titolo = catasto ? titoloCatasto : s.titolo;
    if (!titolo || viste.has(id)) continue;
    viste.add(id);
    const mostrati = per.get(tab) ?? 0;
    if (!catasto && mostrati >= massimo) { eccesso.set(tab, (eccesso.get(tab) ?? 0) + 1); continue; }
    per.set(tab, mostrati + 1);
    const colore = catasto ? coloreCatasto : (coloreTab[tab] ?? '#9aa3ad');
    nodi.push({ id, etichetta: tradotto(titolo), categoria: tab, colore, valore: 1 });
    archi.push({ da: `tab:${tab}`, a: id, peso: 1, colore });
  }
  for (const [tab, n] of eccesso) {
    const id = `sez:${tab}:altre`; // il clic apre il tab (nessuna scheda con questa chiave)
    const colore = coloreTab[tab] ?? '#9aa3ad';
    nodi.push({ id, etichetta: altre(n), categoria: tab, colore, valore: 1 });
    archi.push({ da: `tab:${tab}`, a: id, peso: 1, colore });
  }
  return { nodi, archi };
}
