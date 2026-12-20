// Parte pura della barra di sinistra: senza DOM né mappa, così si prova con node.

// I layer aggiunti a mano (RNDT, «I miei layer») non stanno in nessun modulo: senza questo elenco la pila li scarterebbe.
export const stratiDinamici = hosts => hosts.flatMap(h => h.elenco().map(l => ({ id: l.id, etichetta: l.nome, layers: l.idMappa ?? [] })));
