# Edifici e popolazione

## Edifici e Edifici 3D

Parole chiave: edifici, edificato, impronte, 3D, altezza, uso dell'edificio, popolazione per edificio.

Domande tipiche: Come vedo gli edifici? Posso vederli in 3D? Quanti abitanti ha un edificio?

Il gruppo «Edifici» ha lo strato «Edificato» (da zoom 12), con le impronte di circa 111.800 edifici (unità volumetriche della Carta Tecnica Comunale), e «Edifici 3D», che li estrude. La scheda del luogo mostra l'edificio con il suo uso. La popolazione per edificio è una **stima**. In vista 3D gli edifici dei layer a punti (monumenti, scuole, sedi elettorali, uffici comunali, immobili comunali, MEF, PEBA) sono colorati.

---

## Collegamenti dell'edificio

Parole chiave: collegamenti, edificio, particelle catastali, numeri civici, zona PRG, centro storico, vincoli, zona OMI, sezione di censimento, grafo spaziale.

Domande tipiche: A cosa è collegato un edificio? Su quali particelle catastali cade? In che zona OMI o di censimento si trova?

Quando apri la scheda di un edificio (clic sulla sua area), sotto la voce «Edificio» compare la sezione **«Collegamenti»**: particelle catastali, numeri civici, zona del PRG 2004, centro storico (PPE), vincoli, zona OMI e sezione di censimento sovrapposti all'impronta. I collegamenti arrivano dal grafo spaziale (`dati/grafo/`, calcolato con `scripts/grafo/esporta.py`) per sovrapposizione geometrica: sono **informativi, senza valore legale**; una cella vuota significa nessun collegamento calcolato, non assenza certa. La sezione si carica in un secondo momento dopo l'apertura della scheda; ogni elenco mostra al massimo 8 voci, poi «+N».

---

## Abitanti per sezione di censimento

Parole chiave: popolazione, abitanti, residenti, sezione di censimento, ISTAT, censimento permanente, densità, indicatori.

Domande tipiche: Quanti abitanti ha il mio quartiere? Da dove vengono i dati?

Lo strato «Popolazione per sezione» (gruppo Popolazione) mostra i residenti per sezione di censimento dal censimento permanente ISTAT (2021 e 2023). I valori per sezione sono **stime campionarie**, non conteggi esatti. Nel 2023 le sezioni sono 3.090 contro le 3.600 del 2021. Nel tab «Popolazione» la scheda «Sezione di censimento» riporta il codice ISTAT della sezione e gli indicatori calcolati per l'anno selezionato, una classifica con circoscrizione, quartiere e UPL, e i link a «Esplorazione demografica», ANNCUS e alle mappe bivariate di PalermoHub (densità × offerta di trasporto pubblico, densità dei civici × popolazione, popolazione esposta a rischio idrogeologico).

---

## Trend demografico 2011-2023

Parole chiave: trend, andamento popolazione, calo, crescita, 2011, 2021, 2023, proiezione, 2030, 2035, spopolamento.

Domande tipiche: La popolazione di Palermo cala? Quale quartiere cresce? Cosa succederà al 2035?

Lo strato «Trend della popolazione 2011-2023» (gruppo Popolazione) mostra come cambia la popolazione di UPL, quartieri e circoscrizioni tra i censimenti 2011, 2021 e 2023 (ISTAT). Il colore è la variazione percentuale (viola calo, verde crescita). Il livello (UPL, Quartiere, Circoscrizione) e il simbolo (pillola con la percentuale oppure grafico a linea) si scelgono dalla legenda.

Totali ISTAT: 2011 circa 657.600 abitanti, 2021 circa 635.400, 2023 circa 630.400. Il grafico include uno **scenario di tendenza** al 2030 e al 2035: è una proiezione semplice, con fascia di incertezza, non un modello demografico a coorti. Per il Comune la proiezione centrale al 2035 è circa 606.000 abitanti (fascia 593.700-614.400).

Cautele: il censimento tradizionale 2011 e quello permanente 2021/2023 non sono pienamente confrontabili; un calo in due anni non è una tendenza. Forti aumenti nel centro storico (la UPL «Tribunali o Kalsa» è a +27,3 % tra 2011 e 2021, la I circoscrizione a +14,8 %) vanno letti come ripopolamento, con cautela per il cambio di metodo. La scheda del luogo, nel tab «Popolazione», mostra i grafici dei tre livelli del punto.

---

## Pendolarismo da e verso Palermo (2021)

Parole chiave: pendolarismo, spostamenti casa-lavoro, pendolari, ISTAT 2021, entrata, uscita, saldo, comuni collegati.

Domande tipiche: Quante persone vengono a lavorare a Palermo? Dove vanno a lavorare i palermitani?

Lo strato «Pendolarismo da e verso Palermo 2021» (gruppo Popolazione) mostra gli spostamenti casa-lavoro tra Palermo e gli altri comuni (ISTAT, Censimento 2021): chi esce, chi entra e quanti vivono e lavorano in città, con le classifiche dei comuni collegati. La scheda riporta per il comune cliccato: Entrata (lavorano a Palermo), Uscita (residenti di Palermo) e Saldo (entrata meno uscita). Elaborazione PalermoHub (CC BY 4.0).
