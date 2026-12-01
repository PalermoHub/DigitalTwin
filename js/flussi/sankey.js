// Layout del diagramma di Sankey a tre colonne (fonti → edificio → temi).
// Funzioni pure, senza DOM: le prova `tests/js/flussi-sankey.test.mjs`.
//
// Lo spessore di un collegamento è compresso (`comprimi`): senza, una fonte con cento
// informazioni schiaccerebbe tutte le altre. Il numero vero resta nel titolo e in scheda.

export const COMPRESSIONE = { base: 3, scala: 4 };

/** Spessore in pixel di un collegamento con `n` informazioni (scala compressa). */
export function comprimi(n) {
  return COMPRESSIONE.base + COMPRESSIONE.scala * Math.log2(1 + Math.max(0, n));
}

/**
 * Dispone i nodi di ogni colonna dall'alto in basso.
 *
 * @param {Array<Array<string>>} colonne - identificativi dei nodi, colonna per colonna
 * @param {Array<{da:string, a:string, peso:number}>} archi - collegamenti con il peso in informazioni
 * @param {object} opzioni - passo (distanza fra le colonne), spazio (fra i nodi), largo, margine,
 *                           altezzaMin, altezzaMassima
 * @returns {{pos: Map<string,{x:number,y:number,h:number}>, attacco: Map<object,{parte:number,arriva:number}>,
 *            larghezza:number, altezza:number, ingombro:number}}
 */
export function disponi(colonne, archi, opzioni = {}) {
  const {
    passo = 250, spazio = 18, largo = 12, margine = 140, altezzaMin = 240, altezzaMassima = 2400,
  } = opzioni;

  const peso = new Map(archi.map((e) => [e, comprimi(e.peso)]));
  const uscenti = new Map();
  const entranti = new Map();
  colonne.flat().forEach((id) => { uscenti.set(id, []); entranti.set(id, []); });
  archi.forEach((e) => { uscenti.get(e.da)?.push(e); entranti.get(e.a)?.push(e); });

  const somma = (elenco) => elenco.reduce((s, e) => s + peso.get(e), 0);
  const altezzaNodo = new Map(colonne.flat().map((id) => [
    id, Math.max(18, somma(uscenti.get(id)), somma(entranti.get(id))),
  ]));

  const ingombri = colonne.map((c) => c.reduce((s, id) => s + altezzaNodo.get(id) + spazio, 0));
  const ingombro = Math.max(0, ...ingombri);
  const altezza = Math.min(altezzaMassima, Math.max(altezzaMin, ingombro + 20));

  const pos = new Map();
  colonne.forEach((c, i) => {
    if (!c.length) return;
    const libero = Math.max(0, (altezza - 20 - ingombri[i]) / (c.length + 1));
    let y = 10 + libero;
    c.forEach((id) => {
      pos.set(id, { x: margine + i * passo, y, h: altezzaNodo.get(id) });
      y += altezzaNodo.get(id) + spazio + libero;
    });
  });

  // I collegamenti escono ed entrano nell'ordine dei nodi di destinazione, per non intrecciarsi.
  const attacco = new Map();
  colonne.flat().forEach((id) => {
    [[uscenti, 'parte'], [entranti, 'arriva']].forEach(([mappa, chiave]) => {
      const p = pos.get(id);
      if (!p) return;
      const elenco = mappa.get(id) ?? [];
      let y = p.y + (p.h - somma(elenco)) / 2;
      [...elenco].sort((a, b) => (pos.get(a.da === id ? a.a : a.da)?.y ?? 0) - (pos.get(b.da === id ? b.a : b.da)?.y ?? 0))
        .forEach((e) => {
          attacco.set(e, { ...attacco.get(e), [chiave]: y + peso.get(e) / 2 });
          y += peso.get(e);
        });
    });
  });

  const piene = colonne.filter((c) => c.length).length;
  return { pos, attacco, peso, larghezza: margine * 2 + Math.max(0, piene - 1) * passo + largo, altezza };
}

/** Percorso di un nastro fra due punti, con le curvature del Sankey. */
export function nastro(x0, y0, x1, y1) {
  const mezzo = (x0 + x1) / 2;
  return `M${x0},${y0} C${mezzo},${y0} ${mezzo},${y1} ${x1},${y1}`;
}

/** Dove finisce un nodo (bordo destro) e dove comincia il successivo (bordo sinistro). */
export function bordi(pos, largo) {
  return (id, lato) => {
    const p = pos.get(id);
    if (!p) return null;
    return { x: lato === 'destra' ? p.x + largo : p.x, y: p.y };
  };
}
