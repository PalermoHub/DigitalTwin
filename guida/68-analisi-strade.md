# Analisi strade: salite, discese e accessibilità

## Il layer «Analisi strade»

Parole chiave: analisi strade, pendenza, salite e discese, profilo altimetrico, accessibilità universale, sensi di marcia, senso unico, aree pedonali, strade, sentieri, carrozzina, passeggino, bicicletta, DM 236/1989.

Domande tipiche: Quanto è ripida questa via? Dov'è il profilo altimetrico di una strada? Quali strade di Palermo sono accessibili in carrozzina? Dove ci sono sensi unici? Quali sono le aree pedonali?

Nel pannello Layer, nel gruppo **«Territorio»**, sezione **«Analisi strade»**, ci sono sei strati:

- **«Strade e sentieri per pendenza»** (dallo zoom 10): ogni via è colorata per pendenza media: **verde** fino al 5%, **giallo** 5–8%, **arancione** 8–12%, **rosso scuro** oltre il 12%. I sentieri sono tratteggiati;
- **«Accessibilità universale delle vie»**: punteggio da 0 a 100 per via (pendenza e fondo stradale), in quattro livelli: buono, discreto, scarso, critico;
- **«Sensi di marcia»** (dallo zoom 12): le strade a senso unico con le frecce;
- **«Aree pedonali»**;
- **«Incidenti per via 2015–2023»**: le strade colorate per numero di incidenti (nessuno, 1–9, 10–49, 50–149, 150 o più). In legenda tre grafici: gli incidenti anno per anno (il 2019 manca nella fonte), gli incidenti per km per classe di pendenza (con scelta tra tutte le strade, principali e locali: il traffico pesa più della pendenza) e le dieci vie più pericolose, che si possono toccare per vederle in mappa;
- **«Isocrone: minuti dal servizio più vicino»**: la rete colorata per minuti di viaggio (entro 5, 10, 15 minuti, oltre) da fermate, scuole, pronto soccorso, uffici comunali o monumenti, a piedi, in carrozzina, in bici o in e-bike. Dalla legenda si sceglie servizio, mezzo, vista (a piano, con la pendenza, solo ciò che si perde) e tempo; un grafico mostra i quartieri in cui la pendenza porta più residenti fuori dal tempo scelto.
- **«Dove arrivo: strade raggiungibili entro un tempo»**: si sceglie un punto (con un clic o trascinando l'omino) e le strade raggiungibili entro il tempo scelto, da 1 a 30 minuti, si colorano per minuti. Si sceglie chi si muove (adulto, bambino, anziano, carrozzina, bici, e-bike), se contare la pendenza, le scale e i semafori. Un grafico dà i chilometri raggiunti per fascia di tempo. Sono stime sulla rete di OpenStreetMap, non misure.
- **«Percorso: il tragitto più rapido tra due punti»**: si trascinano i segnaposto A (partenza) e B (arrivo) dalla legenda alla mappa, o si spostano dopo averli messi, e il percorso si calcola da solo. Si sceglie il mezzo (carrozzina, bici, e-bike); in carrozzina si regola la pendenza massima da 3 a 12 %, e se non esiste un percorso la legenda dice con quale limite esisterebbe. Si leggono lunghezza, tempo, salita e discesa, pendenza massima, tratti oltre il 5 %, indice di deviazione e, per le bici, l'allungamento dovuto ai sensi unici. Un grafico dà il profilo altimetrico: passandoci sopra il punto corrispondente compare sulla mappa. Le scale sono sempre escluse; fondo, larghezza, marciapiedi e semafori non sono noti: verifica sempre sul posto.
- **«Isoviste: che cosa si vede lungo la via»**: con lo strato acceso si tocca una via e, per ogni punto (uno ogni 5 m, raggio 100 m), si calcola che cosa si vede tra le facciate degli edifici: un alone giallo mostra l'area vista, una bussola a colori dice quali voci pesano in ogni direzione (verde, quiete, scala umana, chiusura, vista mare, negozi e servizi). Il punto nero si trascina lungo la via (e su un'altra via, se lo si porta sopra) e la legenda dà il voto da 0 a 100. Nella scheda della via, sotto il profilo, compare la sezione «Bussola dell'esposizione» con il voto ad arco, i valori, le frasi che spiegano il risultato e le barre del voto lungo il percorso. Monumenti e uffici si vedono in mappa ma non entrano nel voto. Il calcolo gira nel browser e scarica gli edifici solo attorno alla via: la prima volta può richiedere qualche secondo. È un modello nostro, senza verifica sul posto.

Le soglie seguono il DM 236/1989, il DM 557/1999 e il DM 6792/2001. Le quote vengono dal modello digitale del terreno a 5 m (HR-DTM-5m): sono stime, non una verifica di conformità. Il modello è «nudo»: ponti e sottopassi risultano appiattiti sul terreno.

## La scheda di una via

Parole chiave: scheda via, tab Analisi strade, profilo altimetrico, salita, discesa, pendenza massima, quota, incidenti, margine d'errore.

Domande tipiche: Quanto sale questa strada? Qual è la pendenza massima? Quanti incidenti ci sono stati su questa via? Cosa significa il margine d'errore?

Cliccando su una strada o un sentiero, anche con lo strato spento, nella scheda a destra compare il tab **«Analisi strade»**: identificazione (tipo, lunghezza), pendenza (salita e discesa, pendenza media e massima su 20 m, quote), accessibilità universale con il suo margine d'errore, incidenti 2015–2023 e il **profilo altimetrico**. Passando il mouse sul grafico si legge la quota in ogni punto; l'icona «i» spiega come leggerlo. In fondo alla scheda c'è il link all'app completa «Salite e discese di Palermo» di PalermoHub (percorso, isoviste, vista 3D e classifiche): https://palermohub.opendatasicilia.it/analisi_strade.html
