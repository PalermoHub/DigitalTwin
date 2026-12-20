// Le voci della barra di sinistra che la mappa principale collega in js/app.js: «Stampa», «RNDT», «I miei layer»,
// «Filtri». Stessi moduli dell'app; qui c'è solo il collegamento.
import { t } from '../core/i18n.js';
import { urlDati } from '../core/config.js';
import { costruisciPannello, segnala } from '../core/pannello.js';
import { collegaStampa } from '../core/stampa.js';
import { collegaZone } from '../core/zone.js';
import { impostaZona } from '../core/filtro-zona-punti.js';
import { collegaAnalisiTerritorio } from '../core/analisi-territorio.js';
import { collegaRicercaParticella, cercaOggetti } from '../core/ricerca.js';
import { creaRicercaMappa } from '../core/ricerca-mappa.js';
import { creaFiltraParole } from '../core/pannelli-destra.js';
import { collegaRicercaTerritorio } from '../layers/ricerca-territorio.js';
import { collegaRicercaIncidenti } from '../layers/sicurezza-ricerca.js';
import { collegaRndt, creaInterrogazione } from '../rndt/index.js';
import { creaGruppo, creaGruppoRndt, OPZIONI_MIEI } from '../rndt/gruppo.js';
import { collegaLegendeEsterne } from '../rndt/legenda-ui.js';
import { collegaAggiungi } from '../aggiungi/index.js';
import { migraFileLocali } from '../aggiungi/migrazione.js';
import { collegaFiltroIncidenti } from '../layers/sicurezza-filtro.js';
import { collegaFiltroLinea } from '../layers/trasporto-filtro.js';
import { STRATI_INCIDENTI, legendaSicurezza } from '../layers/sicurezza.js';
import trasporto from '../layers/trasporto.js';
import { stratiDinamici } from './barra-strati.js';

const $ = id => document.getElementById(id);

export function collegaBarra(map, moduli, { suZona = () => {}, inZona = () => false } = {}) {
  try { migraFileLocali(window.localStorage); } catch { /* storage bloccato: niente da spostare */ }
  const gruppoRndt = creaGruppoRndt();
  const gruppoMiei = creaGruppo(OPZIONI_MIEI);
  const pannello = costruisciPannello(map, [...moduli, gruppoRndt.modulo, gruppoMiei.modulo], $('pannello'), $('barra-gruppi'));
  const rndt = collegaRndt(map, $('rndt-pannello'), gruppoRndt);
  const aggiungi = collegaAggiungi(map, gruppoMiei);
  const hosts = [rndt.host, aggiungi.host];
  collegaLegendeEsterne(hosts, $('legende'));
  collegaStampa(map, pannello.tab('stampa', t('app.rail.stampa'), { dopo: 'base' }));

  // «Filtri»: zona, analisi del territorio, incidenti, linea e particella
  let analisi = null;
  const zone = collegaZone(map, {
    selezioni: { circ: $('f-circ'), quart: $('f-quart'), upl: $('f-upl') },
    chips: $('filtri-chips'),
    suCambio: z => { impostaZona(z); analisi?.suCambioZona(z); suZona(z); },
  });
  analisi = collegaAnalisiTerritorio(map, {
    zone, interruttore: $('analisi-switch'), pannello: $('analisi-pannello'),
    // con il cerchio il clic sulla foto sposta il centro: sceglie una zona soltanto con il tab «Filtri» aperto
    cliccabile: e => !e?.luogo && (inZona() || $('gruppo-filtri')?.hidden === false),
  });
  const filtroIncidenti = collegaFiltroIncidenti(map, {
    annoSelect: $('sicurezza-anno'), gravitaSelect: $('sicurezza-gravita'),
    chips: $('filtri-incidenti-chips'), layers: STRATI_INCIDENTI, strato: 'sicurezza-incidenti',
  });
  legendaSicurezza.suTipologie = tipologie => filtroIncidenti.imposta({ tipologie });
  const vaiParticella = collegaRicercaParticella(map, $('cerca-foglio'), $('cerca-numero'), $('cerca-particella-vai'), $('cerca-particella-esito'));
  document.addEventListener('scheda:vai-particella', e => vaiParticella(e.detail.foglio, e.detail.numero));
  const ricercaMappa = creaRicercaMappa({ zone, territorio: collegaRicercaTerritorio(map, collegaRicercaIncidenti(map, filtroIncidenti)), vaiParticella });

  return {
    // per Talia: gli stessi filtri a parole e le stesse ricerche della mappa
    filtraParole: creaFiltraParole(filtroIncidenti),
    cercaOggetti: async testo => [...await cercaOggetti(testo), ...await ricercaMappa(testo)].slice(0, 4),
    interrogazione: creaInterrogazione(hosts),
    zona: zone, // i filtri Circoscrizione / Quartiere / UPL: scelgono anche il territorio della pila
    dinamici: () => stratiDinamici(hosts),
    clicRiservato: e => analisi.clicRiservato(e),
    apriCatalogo: () => rndt.apri(),
    chiudiCatalogo: () => rndt.chiudi(),
    // ciò che filtra i dati senza toccare filtri e stile dei layer: entra nella chiave dei dischi già fotografati
    statoFiltri: () => [...document.querySelectorAll('#pannello-filtri select')].map(s => s.value)
      .concat([...document.querySelectorAll('[id^="filtri-"][id$="chips"]')].map(c => c.textContent)),
    // prima i «miei», così i layer RNDT restano sopra
    ripristina: () => Promise.allSettled([aggiungi.ripristina(), rndt.ripristina()])
      .then(esiti => { for (const e of esiti) if (e.status === 'rejected') segnala(e.reason.message); }),
    // il filtro Linea ha bisogno dei dati del trasporto, caricati da `avvia`
    collegaLinea: () => collegaFiltroLinea(map, { select: $('f-linea'), chips: $('filtri-linea-chips'), ...trasporto.filtro() }),
  };
}
