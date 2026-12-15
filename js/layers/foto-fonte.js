// Ponte tra la simulazione dei mezzi (trasporto.js) e i layer fotorealistici: trasporto.js registra qui chi dà i mezzi e i profili di quota,
// il layer dentro la mappa (foto-mappa.js) li legge. Senza simulazione accesa non ci sono mezzi e il layer disegna solo la città.
export const fonteMezzi = {
  leggiMezzi: () => [],
  preparaProfili: async () => null, // Map chiave rotta → profilo di quota, o null se la simulazione non è pronta
};
