import { creaMappa } from './core/mappa.js';
import { duplicaPrincipale } from './core/menu-sito.js';
import { impostaCatalogo, urlDati, CENTRO, ZOOM } from './core/config.js';
import { costruisciPannello, disattivaStrato, segnala } from './core/pannello.js';
import { collegaInvito } from './core/invito.js';
import { collegaInstallazione } from './core/installa.js';
import { collegaSchermoInteroMobile } from './core/schermo-intero.js';
import { caricaCatalogo, commutaCrediti } from './core/catalogo.js';
import { collegaRail, ICONE_RAIL } from './core/rail.js';
import { creaPannelloInterfaccia } from './core/pannello-interfaccia.js';
import { collegaScheda } from './core/scheda.js';
import { collegaPaddingMappa } from './core/padding-mappa.js';
import { collegaTooltipScheda } from './core/tooltip-scheda.js';
import { collegaRndt, creaInterrogazione } from './rndt/index.js';
import { creaGruppo, creaGruppoRndt, OPZIONI_MIEI } from './rndt/gruppo.js';
import { collegaAggiungi } from './aggiungi/index.js';
import { collegaLegendeEsterne } from './rndt/legenda-ui.js';
import { collegaTooltipLayerEsterni } from './rndt/tooltip.js';
import { collegaTooltipRemoto } from './rndt/tooltip-remoto.js';
import { migraFileLocali } from './aggiungi/migrazione.js';
import { CHIAVE as CHIAVE_GEOIMAGE } from './geoimage/archivio.js';
import { collegaRicerca, collegaRicercaParticella, cercaOggetti, luoghiPreparati } from './core/ricerca.js';
import { collegaSunto } from './core/chat-bot-sunto.js';
import { creaAzioni, posizioneBrowser, stratiAccesi } from './core/chat-bot-azioni.js';
import { EVENTO_IMPORTO } from './core/filtri-parole.js';
import { creaRicercaMappa } from './core/ricerca-mappa.js';
import { collegaNavigatoreMappa } from './core/mappa-navigatore.js';
import { collegaStrumenti, collegaPannelloFiltri } from './core/strumenti.js';
import { collegaCursorePunti } from './core/cursore-punti.js';
import { collegaStampa } from './core/stampa.js';
import { collegaTasto3d } from './core/tasto-3d.js';
import { leggiRitorno, scartaRitorno } from './core/passaggio-3d.js';
import { applicaEsterni } from './core/condivisione-stato.js';
import { collegaChipBarra } from './core/chip-barra.js';
import { collegaZone } from './core/zone.js';
import { impostaZona } from './core/filtro-zona-punti.js';
import { collegaAnalisiTerritorio } from './core/analisi-territorio.js';
import { collegaMirino } from './core/mirino-cad.js';
import { collegaRipristino, collegaTastoDestro } from './core/ripristino.js';
import { preparaCondivisione, collegaCondivisione } from './core/condivisione.js';
import { collegaCestoAllaMappa } from './core/cesto-home.js';
import { creaDifferiti } from './core/differiti.js';
import { creaAvvisoAttesa, mappaFerma } from './core/avviso-attesa.js';
import { collegaTabMobile } from './core/tab-mobile.js';
import { traduciModuli } from './core/traduci-moduli.js';
import confini from './layers/confini.js';
import popolazione from './layers/popolazione.js';
import territorio from './layers/territorio.js';
import edifici from './layers/edifici.js';
import crociferi from './layers/crociferi.js';
import monumenti from './layers/monumenti.js';
import salute from './layers/salute.js';
import prontoSoccorso, { elencoPs, caricaLettura as leggiPronto } from './layers/pronto-soccorso.js';
import { creaFoglioPs } from './core/emergenza-ps.js';
import alberi from './layers/alberi.js';
import fontanelle from './layers/fontanelle.js';
import voli from './layers/voli.js';
import satelliti from './layers/satelliti.js';
import eventi from './layers/eventi.js';
import radarAllerte from './layers/radar-allerte.js';
import traffico from './layers/traffico.js';
import terremoti from './layers/terremoti.js';
import navi from './layers/navi.js';
import scuole from './layers/scuole.js';
import uffici from './layers/uffici.js';
import colonnine from './layers/colonnine.js';
import distributori from './layers/distributori.js';
import incendi from './layers/incendi.js';
import terreBruciate from './layers/terre-bruciate.js';
import analisiStrade from './layers/analisi-strade.js';
import { clicRiservato as clicRiservatoStrade } from './layers/strade-raggio.js';
import { clicRiservato as clicRiservatoPercorso } from './layers/strade-percorso.js';
import { clicRiservato as clicRiservatoIsoviste } from './layers/strade-isoviste.js';
import protezioneCivile from './layers/protezione-civile.js';
import camminabilita from './layers/camminabilita.js';
import luoghiOsm from './layers/luoghi-osm.js';
import isoleCalore from './layers/isole-calore.js';
import mefImmobili from './layers/mef-immobili.js';
import peba from './layers/peba.js';
import pnrr from './layers/pnrr.js';
import opere from './layers/opere.js';
import pianoTriennale from './layers/piano-triennale.js';
import pendolarismo from './layers/pendolarismo.js';
import trendPopolazione from './layers/trend-popolazione.js';
import pai from './layers/pai.js';
import trasporto from './layers/trasporto.js';
import sicurezza, { STRATI_INCIDENTI, legendaSicurezza } from './layers/sicurezza.js';
import { collegaFiltroIncidenti } from './layers/sicurezza-filtro.js';
import { collegaRicercaTerritorio } from './layers/ricerca-territorio.js';
import { collegaRicercaIncidenti } from './layers/sicurezza-ricerca.js';
import { collegaFiltroLinea } from './layers/trasporto-filtro.js';
import terreno from './layers/terreno.js';
import base from './layers/base.js';
import { t } from './core/i18n.js';
import { logoPalermoHub } from './core/logo-pahub.js';
import { collegaModoEmergenza, inModoEmergenza, zoomMinimoEmergenza } from './core/modo-emergenza.js';
import { creaRegolatoreRaggio } from './core/raggio-vicini.js';
import { caricaOpzioniSelezione } from './core/opzioni-selezione.js';
import { caricaLiveZoom, collegaLiveZoom, creaInterruttoreLegenda as interruttoreLiveZoomLegenda } from './core/live-zoom.js';

// telefono: barra a quattro tab (Mappa, Strati, Aggiungi, Info) e foglio degli strati; la legenda si può ridurre
let apriTalia = () => {}; // tab Talia della modalità emergenza: si completa insieme ai pannelli
let tornaAllaMappa = () => {}; // si completa quando i pannelli laterali esistono
let filtraDaTalia = () => null; // applica i filtri a parole del Chat bot (vedi più sotto)
let ricercaMappa = null; // ricerche che usano la mappa, per il Chat bot (vedi creaRicercaMappa)
const tab = collegaTabMobile(document, { barraTitolo: document.querySelector('#barra-strati .barra-titolo'), suMappa: () => tornaAllaMappa() });
document.getElementById('corpo').append(tab.barra);
document.getElementById('chiudi-strati').addEventListener('click', () => tab.imposta(null));
caricaLiveZoom(localStorage);
caricaOpzioniSelezione(localStorage); // dettagli e voci della selezione: restano come l'utente le ha lasciate
const regolatoreRaggio = creaRegolatoreRaggio(localStorage);
regolatoreRaggio.prepend(interruttoreLiveZoomLegenda(localStorage));
document.getElementById('legende-box').append(regolatoreRaggio);
const riduciLegenda = document.getElementById('legende-riduci');
riduciLegenda.addEventListener('click', () => {
  const ridotta = document.getElementById('legende-box').classList.toggle('ridotta');
  riduciLegenda.setAttribute('aria-expanded', String(!ridotta));
  riduciLegenda.textContent = ridotta ? t('app.legenda.apri') : t('html.legende.riduci');
});

// ordine = ordine di sovrapposizione dei layer (il primo sta sotto)
const MODULI = [base, terreno, popolazione, territorio, mefImmobili, peba, pnrr, opere, pianoTriennale, pendolarismo, trendPopolazione, edifici, crociferi, pai, monumenti, alberi, fontanelle, trasporto, voli, navi, traffico, eventi, terremoti, satelliti, radarAllerte, salute, prontoSoccorso, sicurezza, colonnine, distributori, uffici, scuole, incendi, terreBruciate, protezioneCivile, isoleCalore, camminabilita, analisiStrade, luoghiOsm, confini];
traduciModuli(MODULI); // in inglese: titoli, etichette e descrizioni dei layer dai dizionari (lbl.*)

const catalogoPromessa = caricaCatalogo().catch(() => null);
// la sola lettura di sessionStorage può lanciare (storage bloccato): non deve fermare l'avvio
const sessione = () => { try { return window.sessionStorage; } catch { return null; } };
// «Indietro» che riprende la pagina dalla memoria: la mappa è già com'era
window.addEventListener('pageshow', e => { if (e.persisted) scartaRitorno(sessione()); });
const condivisionePromessa = preparaCondivisione(window); // un link condiviso porta le preferenze del mittente: va letto prima dei pannelli

// Gli strati puntuali nascono spenti, ma la scheda li interroga anche da spenti: i loro dati (GeoJSON) non bloccano l'avvio.
// Partono in secondo piano alla prima interazione o dopo 30 s (o alla prima accensione, o al primo clic sulla mappa, se arriva prima): vedi core/differiti.js.
// Il trasporto resta fuori perché il filtro Linea ha bisogno dei suoi dati subito.
const DIFFERITI = new Set(['monumenti', 'alberi', 'fontanelle', 'scuole', 'uffici', 'colonnine', 'distributori', 'mef-immobili', 'pnrr', 'opere', 'piano-triennale', 'pendolarismo', 'trend-popolazione', 'voli', 'navi', 'satelliti', 'luoghi-osm']);

// La ricerca nelle guide (circa 60 KB di testi) si carica alla prima ricerca: i suggerimenti delle altre fonti non aspettano.
const collegaRicercaGuide = (apri, altra) => {
  let guide = null;
  return {
    async suggerisci(testo) {
      guide ??= import('./core/ricerca-guide.js').then(m => m.collegaRicercaGuide(apri, altra));
      return (await guide).suggerisci(testo);
    },
  };
};

// la mappa (hash: true) riscrive subito l'hash con la vista: la scheda richiesta dall'indirizzo (#guida, #fonti…) va letta prima
const SCHEDA_INDIRIZZO = location.hash.slice(1);
const map = creaMappa('mappa', () => segnala(t('app.basemap.errore')));
collegaLiveZoom(map);
// mirino stile CAD: due assi che seguono il mouse, si spegne dal tab Opzioni
collegaMirino(map, (() => { try { return window.localStorage; } catch { return null; } })());
collegaPaddingMappa(map);
// Se i dati in ritardo servono subito (strato acceso, clic sulla mappa) e non sono ancora arrivati, un avviso lo dice.
const attesaDati = creaAvvisoAttesa(document.getElementById('avvisi'), t('avviso.attesaCaricamento'));
// Qualunque strato acceso che tarda a comparire (dati o tile pesanti) mostra lo stesso avviso, finché la mappa non è ferma.
document.addEventListener('change', e => {
  if (e.target.matches?.('input[id^="strato-"]:checked')) attesaDati.durante(mappaFerma(map));
});
const differiti = creaDifferiti(map, { segnala, suAttesa: p => attesaDati.durante(p) });
const caricaDifferiti = () => differiti.tutti().then(() => { window.dt.differitiPronti = true; });
window.dt = {
  map, moduli: Object.fromEntries(MODULI.map(m => [m.id, m])), pronto: false, differitiPronti: false,
  clicRiservato: e => clicRiservatoStrade() || clicRiservatoPercorso() || clicRiservatoIsoviste() || window.dt.clicRiservatoZona?.(e),
  differiti: () => window.dt.differitiPronti ? Promise.resolve() : attesaDati.durante(caricaDifferiti()), // chiesto dalla scheda e dai test
};

// Un errore su una sorgente disattiva solo gli strati che la usano e li nomina nell'avviso
// (con l'etichetta del pannello, non con l'id tecnico).
const STRATI = MODULI.flatMap(m => m.strati);
map.on('error', e => {
  if (!e.sourceId || /^(rndt|miei)-/.test(e.sourceId)) return; // gli errori dei layer RNDT e dei «miei layer» li segnalano gli host
  if (e.error?.name === 'AbortError') return; // richiesta annullata di proposito (es. setData() durante il primo caricamento): non è un errore dello strato
  // un tile raster mancante (404 fuori dall'area coperta, es. PRG 2004 su github.io) è normale: non spegne lo strato
  if (e.tile && map.getSource(e.sourceId)?.type === 'raster') return;
  const colpiti = STRATI.filter(s => s.layers.some(id => map.getLayer(id)?.source === e.sourceId));
  if (!colpiti.length) return segnala(t('avviso.stratoNonCaricato.dettaglio', { nome: e.sourceId }));
  segnala(t('avviso.stratoNonCaricato.dettaglio', { nome: colpiti.map(s => s.etichetta).join(', ') }));
  colpiti.forEach(s => disattivaStrato(map, s));
});

// Gli strati si aggiungono appena lo stile è pronto, senza aspettare i tile della base:
// così una base lenta o irraggiungibile non blocca il viewer.
map.once('style.load', async () => {
  const catalogo = await catalogoPromessa;
  const condivisione = await condivisionePromessa;
  if (catalogo) impostaCatalogo(catalogo);
  else segnala(t('app.catalogo.errore'));

  for (const m of MODULI) { if (DIFFERITI.has(m.id)) differiti.aggiungi(m); else m.aggiungiSorgenti(map); }
  for (const m of MODULI) m.aggiungiLayer(map);
  try { migraFileLocali(window.localStorage); } catch { /* storage bloccato: niente da spostare */ }
  const gruppoRndt = creaGruppoRndt(); // ultimi gruppi della barra: i loro layer arrivano a runtime
  const gruppoMiei = creaGruppo(OPZIONI_MIEI);
  const pannelloStrati = costruisciPannello(map, [...MODULI, gruppoRndt.modulo, gruppoMiei.modulo], document.getElementById('pannello'), document.getElementById('barra-gruppi'));
  const rndt = collegaRndt(map, document.getElementById('rndt-pannello'), gruppoRndt);
  const aggiungi = collegaAggiungi(map, gruppoMiei);
  collegaLegendeEsterne([rndt.host, aggiungi.host], document.getElementById('legende')); // legende dei layer di servizi esterni
  collegaTooltipLayerEsterni(map, [rndt.host, aggiungi.host]); // tooltip dei layer vettoriali aggiunti
  collegaTooltipScheda(map, MODULI);
  const interrogazione = creaInterrogazione([rndt.host, aggiungi.host]); // la scheda interroga i layer RNDT e i «miei layer»
  collegaTooltipRemoto(map, interrogazione); // lo stesso vale per il tooltip dei WMS e degli ArcGIS a immagine, a mouse fermo
  collegaScheda(map, MODULI, document.getElementById('scheda'), { rndt: interrogazione });
  // Geoimage (circa 100 KB di moduli) si carica al primo clic sul suo tab, o all'avvio solo se c'è un progetto da ripristinare.
  const pannelloGeo = document.getElementById('geoimage-pannello');
  let geoPronto = null;
  const caricaGeoimage = () => geoPronto ??= import('./geoimage/index.js').then(({ collegaGeoimage }) => {
    const g = collegaGeoimage(map, pannelloGeo);
    window.dt.geoimage = g;
    return g;
  });
  const geoimage = {
    async apri() { // il pannello si apre subito, con un segnaposto che il modulo sostituisce appena caricato
      if (!geoPronto) pannelloGeo.textContent = t('app.caricamento');
      pannelloGeo.hidden = false;
      try { await caricaGeoimage(); } catch (e) { geoPronto = null; pannelloGeo.hidden = true; segnala(t('app.geoimage.errore', { msg: e.message })); }
    },
    chiudi() { pannelloGeo.hidden = true; },
    async ripristina() {
      let salvato = null;
      try { salvato = window.localStorage.getItem(CHIAVE_GEOIMAGE); } catch { /* storage bloccato: niente da ripristinare */ }
      if (salvato) (await caricaGeoimage().catch(() => null))?.ripristina();
    },
  };
  // Tema dell'interfaccia: il pannello si costruisce al primo clic sul suo tab; un tema salvato è già applicato dallo script in <head>
  const pannelloTema = document.getElementById('tema-ui-pannello');
  const temaUi = {
    apri() {
      if (!pannelloTema.childElementCount) creaPannelloInterfaccia(pannelloTema, { storage: window.localStorage, bottoneTema: document.getElementById('btn-tema'), segnala });
      pannelloTema.hidden = false;
    },
    chiudi() { pannelloTema.hidden = true; },
  };
  collegaSunto(); // il riassunto della scheda si ricorda anche prima che il Chat bot sia aperto
  // Chat bot: il pannello si costruisce al primo clic sul suo tab o sulla sua icona
  const pannelloChat = document.getElementById('chatbot-pannello');
  const chatBot = {
    async apri() {
      if (!pannelloChat.childElementCount) {
        const { creaChatBot } = await import('./core/chat-bot.js');
        // le ricerche che usano la mappa (zone, incendi, PAI, particelle) si collegano più sotto: qui si legge il valore al momento della domanda
        let classifica = null; // il file si scarica alla prima domanda che lo usa
        const azioni = creaAzioni({
          voci: luoghiPreparati, posizione: posizioneBrowser, attivi: () => stratiAccesi(document), filtra: filtraDaTalia,
          classifica: () => (classifica ??= fetch(urlDati('popolazione/classifica.json')).then(r => { if (!r.ok) throw new Error('classifica'); return r.json(); }).catch(err => { classifica = null; throw err; })),
        });
        creaChatBot(pannelloChat, { azioni, cercaOggetti: async testo => [...await cercaOggetti(testo), ...(await ricercaMappa?.(testo) ?? [])].slice(0, 4) });
      }
      pannelloChat.hidden = false;
    },
    chiudi() { pannelloChat.hidden = true; },
  };
  const rail = collegaRail(document.getElementById('rail-pannelli'), [
    { id: 'scheda', etichetta: t('app.rail.scheda'), pannello: document.getElementById('scheda') },
    { id: 'rndt', etichetta: 'RNDT', pannello: document.getElementById('rndt-pannello'), apri: rndt.apri, chiudi: rndt.chiudi },
    { id: 'geoimage', etichetta: t('app.rail.geoimage'), pannello: pannelloGeo, apri: geoimage.apri, chiudi: geoimage.chiudi },
    { id: 'tema', etichetta: t('app.rail.tema'), pannello: pannelloTema, apri: temaUi.apri, chiudi: temaUi.chiudi },
    { id: 'chatbot', etichetta: t('app.rail.chatbot'), pannello: pannelloChat, apri: chatBot.apri, chiudi: chatBot.chiudi },
  ]);
  // su mobile la barra laterale non c'è: Geoimage si apre dal pannello Strati
  const btnGeo = Object.assign(document.createElement('button'), { type: 'button', id: 'btn-geoimage-m', className: 'btn-pannello-mobile', title: t('html.geoimage.aria') });
  btnGeo.innerHTML = `${ICONE_RAIL.geoimage}<span class="et">Geoimage</span>`;
  btnGeo.addEventListener('click', () => { tab.imposta(null); rail.commuta('geoimage'); });
  const btnTema = Object.assign(document.createElement('button'), { type: 'button', id: 'btn-tema-ui-m', className: 'btn-pannello-mobile', title: t('html.temaUi.aria') });
  btnTema.innerHTML = `${ICONE_RAIL.tema}<span class="et">${t('app.rail.tema')}</span>`;
  btnTema.addEventListener('click', () => { tab.imposta(null); rail.commuta('tema'); });
  const btnChat = Object.assign(document.createElement('button'), { type: 'button', id: 'btn-chatbot-m', className: 'btn-pannello-mobile', title: t('html.chatbot.aria') });
  btnChat.innerHTML = `${ICONE_RAIL.chatbot}<span class="et">${t('app.rail.chatbot')}</span>`;
  btnChat.addEventListener('click', () => { tab.imposta(null); rail.commuta('chatbot'); });
  // il catalogo RNDT sta tra i riquadri di «Aggiungi»; l'elenco dei layer RNDT aggiunti è in cima al suo pannello
  const btnCatalogo = Object.assign(document.createElement('button'), { type: 'button', id: 'btn-rndt-m', className: 'btn-pannello-mobile', title: t('html.btn.rndt') });
  btnCatalogo.innerHTML = `${ICONE_RAIL.rndt}<span class="et">${t('html.btn.rndt.aria')}</span>`;
  btnCatalogo.addEventListener('click', () => { tab.imposta(null); rail.commuta('rndt'); });
  document.getElementById('barra-gruppi').append(btnCatalogo, btnGeo, btnTema, btnChat);
  document.getElementById('btn-rndt').addEventListener('click', () => rail.commuta('rndt'));
  const btnChatBarra = document.getElementById('btn-chatbot');
  btnChatBarra.addEventListener('click', () => rail.commuta('chatbot'));
  new MutationObserver(() => btnChatBarra.setAttribute('aria-pressed', String(!pannelloChat.hidden && !pannelloChat.classList.contains('collassato'))))
    .observe(pannelloChat, { attributes: true, attributeFilter: ['hidden', 'class'] });
  document.addEventListener('scheda:mostra', () => rail.mostra('scheda'));
  // dalla scheda: Talia si apre (creata al primo uso) e racconta il luogo
  document.addEventListener('talia:racconta', async e => {
    await chatBot.apri();
    rail.mostra('chatbot');
    document.dispatchEvent(new CustomEvent('talia:racconta-pronto', { detail: e.detail }));
  });
  document.addEventListener('scheda:vai', () => rail.mostra('scheda')); // dal Chat bot: la scheda torna in primo piano
  // telefono con il Piano di emergenza acceso: barra con soli Mappa e Talia (il resto lo nasconde il CSS)
  apriTalia = () => { tab.imposta(null); rail.commuta('chatbot'); };
  const foglioPs = creaFoglioPs(document, { leggi: elencoPs, aggiorna: () => leggiPronto() });
  const iconeEmergenza = { ps: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21V6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v15M2 21h20M12 9v6M9 12h6"/></svg>', home: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M8 8.5h5v4H8z"/></svg>', gps: document.getElementById('btn-posizione').innerHTML, condividi: document.getElementById('btn-condividi').innerHTML, talia: ICONE_RAIL.chatbot, esci: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' };
  const zoomMinimoNormale = map.getMinZoom();
  const rischiAccesi = () => map.getStyle().layers.some(l => l.id.startsWith('pai-') && !l.id.endsWith('-hit') && map.getLayoutProperty(l.id, 'visibility') === 'visible');
  const aggiornaZoomMinimo = () => map.setMinZoom(inModoEmergenza() ? zoomMinimoEmergenza(rischiAccesi()) : zoomMinimoNormale);
  document.addEventListener('change', e => { if (e.target?.id?.startsWith('strato-')) setTimeout(aggiornaZoomMinimo, 0); });
  const emergenza = collegaModoEmergenza(document, { barraTab: tab.barra, icone: iconeEmergenza, suHome: () => map.flyTo({ center: CENTRO, zoom: ZOOM, bearing: 0, pitch: 0 }), suGps: () => document.getElementById('btn-posizione').click(), suCondividi: () => document.getElementById('btn-condividi').click(), suTalia: () => { foglioPs.chiudi(); apriTalia(); }, suPs: () => { // foglio dei pronto soccorso: accende lo strato (spilli sulla mappa), chiude scheda e pannelli, un secondo clic lo richiude
    if (foglioPs.aperto()) { foglioPs.chiudi(); return; }
    tab.imposta(null); for (const id of ['rndt', 'geoimage', 'tema', 'chatbot']) rail.chiudi(id);
    document.querySelector('#scheda:not([hidden]) .scheda-x')?.click();
    const casella = document.getElementById('strato-pronto-soccorso');
    if (casella && !casella.checked && !casella.disabled) { casella.checked = true; casella.dispatchEvent(new Event('change', { bubbles: true })); }
    foglioPs.apri();
  }, suAttiva: () => { tab.imposta(null); for (const id of ['rndt', 'geoimage', 'tema', 'chatbot']) rail.chiudi(id); }, suModo: ora => { if (!ora) foglioPs.chiudi(); aggiornaZoomMinimo(); } }); // in emergenza lo zoom minimo si ferma dove si vedono i poligoni
  emergenza.aggiorna();
  map.once('idle', () => { emergenza.aggiorna(); aggiornaZoomMinimo(); });
  tornaAllaMappa = () => { rail.chiudi('rndt'); rail.chiudi('geoimage'); rail.chiudi('tema'); rail.chiudi('chatbot'); if (inModoEmergenza()) document.querySelector('#scheda:not([hidden]) .scheda-x')?.click(); /* in emergenza «Mappa» chiude anche la scheda */ document.getElementById('crediti').open && document.getElementById('crediti').close(); };
  const esterni = Promise.allSettled([
    aggiungi.ripristina(), // i layer aggiunti dall'utente tornano prima, così quelli RNDT restano sopra
    rndt.ripristina(), // i layer RNDT della sessione precedente tornano sopra tutti gli altri
  ]);
  geoimage.ripristina(); // e la mappa storica di Geoimage, se c'era
  window.dt.geoimage ??= geoimage;
  const vaiParticella = collegaRicercaParticella(map, document.getElementById('cerca-foglio'), document.getElementById('cerca-numero'),
    document.getElementById('cerca-particella-vai'), document.getElementById('cerca-particella-esito'));
  // «Mappa» nella scheda della particella: porta alla particella e ne evidenzia i bordi, come la ricerca per foglio e particella
  document.addEventListener('scheda:vai-particella', e => vaiParticella(e.detail.foglio, e.detail.numero));
  let analisi = null; // collegata subito dopo: collegaZone chiama suCambio già alla creazione
  const zone = collegaZone(map, {
    selezioni: { circ: document.getElementById('f-circ'), quart: document.getElementById('f-quart'), upl: document.getElementById('f-upl') },
    chips: document.getElementById('filtri-chips'),
    suCambio: z => { impostaZona(z); analisi?.suCambioZona(z); },
  });
  analisi = collegaAnalisiTerritorio(map, {
    zone, interruttore: document.getElementById('analisi-switch'), pannello: document.getElementById('analisi-pannello'),
  });
  window.dt.clicRiservatoZona = e => analisi.clicRiservato(e);
  const filtroIncidenti = collegaFiltroIncidenti(map, {
    annoSelect: document.getElementById('sicurezza-anno'), gravitaSelect: document.getElementById('sicurezza-gravita'),
    chips: document.getElementById('filtri-incidenti-chips'), layers: STRATI_INCIDENTI, strato: 'sicurezza-incidenti',
  });
  // filtri scritti a parole nel Chat bot: importo per PNRR e opere, anno e gravità per gli incidenti; restituiscono la funzione che li toglie
  filtraDaTalia = f => {
    const accendi = id => {
      const casella = document.getElementById(`strato-${id}`);
      if (casella && !casella.checked && !casella.disabled) { casella.checked = true; casella.dispatchEvent(new Event('change', { bubbles: true })); }
    };
    if (f.strato === 'incidenti') {
      filtroIncidenti.imposta({ anno: f.anno ? String(f.anno) : '', gravita: f.gravita ?? '' });
      return () => filtroIncidenti.imposta({ anno: '', gravita: '' });
    }
    accendi(f.strato);
    document.dispatchEvent(new CustomEvent(EVENTO_IMPORTO, { detail: { strato: f.strato, min: f.min, max: f.max } }));
    return () => document.dispatchEvent(new CustomEvent(EVENTO_IMPORTO, { detail: { strato: f.strato, min: null, max: null } }));
  };
  legendaSicurezza.suTipologie = tipologie => filtroIncidenti.imposta({ tipologie }); // la legenda degli incidenti filtra per gravità
  // gli argomenti delle tre guide: la pagina si apre (la stessa già aperta resta) e scorre alla sezione
  const apriGuida = (scheda, sezione) => {
    const foglio = document.getElementById('crediti');
    if (!(foglio.open && foglio.dataset.tab === scheda)) commuta(scheda);
    if (sezione) document.getElementById(sezione)?.scrollIntoView({ block: 'start' });
  };
  document.addEventListener('guida:apri', e => apriGuida(e.detail.scheda, e.detail.sezione)); // dal Chat bot
  const ricercaTerritorio = collegaRicercaTerritorio(map, collegaRicercaIncidenti(map, filtroIncidenti));
  ricercaMappa = creaRicercaMappa({ zone, territorio: ricercaTerritorio, vaiParticella });
  collegaRicerca(map, document.getElementById('cerca'),
    document.getElementById('cerca-testo'), document.getElementById('cerca-risultati'), vaiParticella, zone,
    collegaRicercaGuide(apriGuida, ricercaTerritorio));
  collegaPannelloFiltri(document.getElementById('cerca-filtri'), document.getElementById('cerca-particella-esito'));
  collegaStrumenti(map);
  collegaChipBarra(document.getElementById('strati-chip'), document.getElementById('barra-strumenti')); // i chip scendono sotto la barra se la toccano
  // La Tabella (circa 80 KB di moduli) si carica al primo clic sul suo pulsante, che poi la comanda da sé.
  const pulsanteTabella = document.getElementById('btn-tabella');
  let tabellaPronta = null;
  const caricaTabella = () => tabellaPronta ??= import('./core/tabella/index.js')
    .then(({ collegaTabella }) => (window.dt.tabella = collegaTabella(map, { pulsante: pulsanteTabella })))
    .catch(e => { tabellaPronta = null; segnala(t('app.tabella.errore', { msg: e.message })); });
  window.dt.tabella = { apri: () => caricaTabella().then(tabella => tabella?.apri()) };
  pulsanteTabella.addEventListener('click', () => { if (!tabellaPronta) window.dt.tabella.apri(); }, { capture: true });
  // su mobile la barra strumenti non c'è: la tabella si apre dal foglio Strati (riguarda i layer accesi)
  const btnTabella = Object.assign(document.createElement('button'), { type: 'button', id: 'btn-tabella-m', className: 'btn-pannello-mobile', title: t('html.btn.tabella') });
  btnTabella.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="20" height="20" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/></svg><span class="et">${t('tab.tabella')}</span>`;
  btnTabella.addEventListener('click', () => { tab.imposta(null); window.dt.tabella.apri(); });
  document.getElementById('barra-gruppi').append(btnTabella);
  // strati in 3D: dalla barra strumenti e, su mobile, dal foglio Strati; aprono lo Spaccato
  const btnStrati3d = Object.assign(document.createElement('button'), { type: 'button', id: 'btn-strati3d-m', className: 'btn-pannello-mobile' });
  btnStrati3d.innerHTML = `${document.getElementById('btn-strati3d').querySelector('svg').outerHTML.replace(/width="\d+" height="\d+"/, 'width="22" height="22"')}<span class="et">${t('tab.strati3d')} <span class="strati3d-beta strati3d-beta--mini">β</span></span>`;
  btnStrati3d.addEventListener('click', () => tab.imposta(null), { capture: true });
  document.getElementById('barra-gruppi').append(btnStrati3d);
  collegaTasto3d(map, [document.getElementById('btn-strati3d'), btnStrati3d]);
  collegaCursorePunti(map);
  // «Stampa» è un tab del pannello di sinistra, subito dopo «Mappe di base»; il contenuto si crea al primo clic sul tab (nessun pulsante nella barra strumenti)
  const sezioneStampa = pannelloStrati.tab('stampa', t('app.rail.stampa'), { dopo: 'base' });
  collegaStampa(map, sezioneStampa);
  const archivioLocale = (() => { try { return window.localStorage; } catch { return null; } })();
  window.dt.condivisione = collegaCondivisione(map, document.getElementById('btn-condividi'), { storage: archivioLocale });
  if (condivisione.invalido) segnala(t('app.link.invalido'));
  // coordinate sotto il puntatore (a mouse fermo fuori dalla mappa, il centro) e zoom nel piè di pagina
  const piedeCoord = document.getElementById('piede-coord');
  let puntatore = null;
  const aggiornaCoord = () => {
    const c = puntatore ?? map.getCenter();
    piedeCoord.textContent = `${c.lat.toFixed(4)}, ${c.lng.toFixed(4)} · zoom ${map.getZoom().toFixed(1)}`;
  };
  map.on('mousemove', e => { puntatore = e.lngLat; aggiornaCoord(); });
  map.getCanvas().addEventListener('mouseleave', () => { puntatore = null; aggiornaCoord(); });
  map.on('move', () => { if (!puntatore) aggiornaCoord(); });
  map.on('zoom', aggiornaCoord);
  aggiornaCoord();
  // scala metrica in basso a destra (segue il pannello via CSS)
  map.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 120 }), 'bottom-right');
  // logo PA Hub sopra la scala (aggiunto dopo: MapLibre lo impila più in alto), si sposta con lei
  map.addControl(logoPalermoHub(), 'bottom-right');
  window.dt.ombre = collegaNavigatoreMappa(map).ombre;
  // toglie la selezione in mappa (popup degli strati e scheda del luogo con evidenza e mirino); true se c'era qualcosa da togliere
  const deseleziona = () => {
    const popup = document.querySelectorAll('.traffico-popup .traffico-chiudi');
    popup.forEach(b => b.click());
    const scheda = document.getElementById('scheda');
    if (!scheda.hidden) { scheda.querySelector('.scheda-x')?.click(); return true; }
    return popup.length > 0;
  };
  collegaRipristino(document.getElementById('cerca-ripristina'), (() => { try { return window.localStorage; } catch { return null; } })(), undefined, undefined, deseleziona);
  collegaTastoDestro(map, deseleziona);

  const esiti = await Promise.allSettled(MODULI.filter(m => m.avvia && !DIFFERITI.has(m.id)).map(m => m.avvia(map)));
  esiti.forEach(e => { if (e.status === 'rejected') segnala(t('avviso.stratoNonCaricato.dettaglio', { nome: e.reason?.message ?? e.reason })); });
  // il filtro Linea ha bisogno dei dati del trasporto, caricati da `avvia`
  collegaFiltroLinea(map, { select: document.getElementById('f-linea'), chips: document.getElementById('filtri-linea-chips'), ...trasporto.filtro() });

  const foglio = document.getElementById('crediti');
  const menu = document.getElementById('menu-info');
  const toggle = document.getElementById('menu-info-toggle');
  const tendine = [...menu.querySelectorAll('.menu-tendina')];
  tendine.forEach(duplicaPrincipale);
  const chiudiTendine = salvo => tendine.forEach(t => {
    if (t === salvo) return;
    t.classList.remove('aperta'); t.querySelector('.menu-tendina-toggle').setAttribute('aria-expanded', 'false');
  });
  const chiudiMenu = () => { menu.classList.remove('aperto'); toggle.setAttribute('aria-expanded', 'false'); chiudiTendine(); };
  tendine.forEach(t => t.querySelector('.menu-tendina-toggle').addEventListener('click', () => {
    chiudiTendine(t); // una sola tendina aperta alla volta
    t.querySelector('.menu-tendina-toggle').setAttribute('aria-expanded', String(t.classList.toggle('aperta')));
  }));
  document.addEventListener('click', e => chiudiTendine(e.target.closest('.menu-tendina')));
  const commuta = tab => {
    if (tab === 'mappa') return foglio.open && foglio.close();
    if (catalogo) Promise.resolve(commutaCrediti(foglio, catalogo, [...MODULI, gruppoRndt.modulo, gruppoMiei.modulo], tab)).catch(e => segnala(t('app.pagine.errore', { msg: e.message })));
    else segnala(t('app.fonti.errore'));
  };
  const segnaVoci = tab => menu.querySelectorAll('button,[href][data-scheda]').forEach(b => {
    if (b.dataset.scheda === (tab ?? 'mappa')) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  const segna = tab => { segnaVoci(tab); tendine.forEach(t => t.querySelector('.menu-tendina-toggle').classList.toggle('attiva', !!t.querySelector('[aria-current="page"]'))); };
  menu.addEventListener('click', e => {
    const b = e.target.closest('button[data-scheda]');
    if (!b) return;
    commuta(b.dataset.scheda);
    chiudiMenu();
    tab.imposta(null); // sul telefono la pagina scelta si apre sopra la mappa e il foglio Info si chiude
  });
  // interruttore del tema scuro nell'header (sul telefono il pulsante della barra strumenti non c'è): segue lo stesso pulsante
  const interruttoreTema = document.getElementById('switch-tema');
  const mostraInterruttore = scuro => interruttoreTema.setAttribute('aria-checked', String(scuro));
  mostraInterruttore(document.documentElement.dataset.tema === 'scuro');
  interruttoreTema.addEventListener('click', () => document.getElementById('btn-tema').click());
  document.addEventListener('tema', e => mostraInterruttore(e.detail));
  toggle.addEventListener('click', () => {
    const aperto = menu.classList.toggle('aperto');
    toggle.setAttribute('aria-expanded', String(aperto));
  });
  // ogni sezione ha il suo indirizzo (#fonti, #guida…): si può condividere e si riapre al caricamento
  const indirizzo = id => history.replaceState(null, '', id ? `#${id}` : location.pathname + location.search);
  foglio.addEventListener('scheda', e => { segna(e.detail); indirizzo(e.detail); });
  foglio.addEventListener('close', () => { segna(null); indirizzo(null); });
  document.getElementById('app-logo').addEventListener('click', e => { if (foglio.open) { e.preventDefault(); foglio.close(); } });
  const iniziale = SCHEDA_INDIRIZZO;
  if (menu.querySelector(`[data-scheda="${iniziale}"]`) && iniziale !== 'mappa') commuta(iniziale);
  // dalla home sul telefono: #strati e #aggiungi aprono il foglio corrispondente (su schermi larghi il tab non c'è e non succede nulla)
  if ((iniziale === 'strati' || iniziale === 'aggiungi') && matchMedia('(max-width: 720px)').matches) tab.imposta(iniziale);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (foglio.open) foglio.close();
    else chiudiMenu();
  });
  collegaInvito(map, document, (() => { try { return window.localStorage; } catch { return null; } })(), { url: location.search });
  collegaInstallazione(document, window, (() => { try { return window.localStorage; } catch { return null; } })());
  collegaSchermoInteroMobile(document, window);
  // di ritorno dallo Spaccato si ritrovano layer e vista di prima, anche se la mappa era nata da un link condiviso
  const ritorno = leggiRitorno(sessione(), performance.getEntriesByType('navigation')[0]?.type);
  const daApplicare = ritorno ?? condivisione.stato; // il ritorno c'è solo col suo segno o con «Indietro»
  if (daApplicare) {
    const ignorati = window.dt.condivisione.applica(daApplicare);
    if (ritorno) esterni.then(() => applicaEsterni(ritorno.a, document));
    if (ignorati.length) segnala(t('app.link.ignorati', { elenco: ignorati.join(', ') }));
  }
  try { collegaCestoAllaMappa(document, window.sessionStorage); } catch { /* storage non disponibile */ }
  window.dt.pronto = true;
  // I dati differiti (alcuni MB) partono alla prima interazione, o dopo 30 s: chi guarda soltanto la mappa non li scarica.
  // Un clic sulla mappa arrivato prima li attende comunque (core/scheda.js).
  const primaInterazione = new AbortController();
  const avviaDifferiti = () => {
    if (primaInterazione.signal.aborted) return;
    primaInterazione.abort();
    (window.requestIdleCallback ?? (f => f()))(() => {
      caricaDifferiti();
      import('./core/ricerca-guide.js').catch(() => {}); // la prima ricerca nelle guide non aspetta la rete
    });
  };
  for (const evento of ['pointerdown', 'wheel', 'keydown', 'touchstart']) window.addEventListener(evento, avviaDifferiti, { capture: true, passive: true, signal: primaInterazione.signal });
  setTimeout(avviaDifferiti, 30000);
});

// Service worker (sw.js): visite ripetute immediate e interfaccia anche senza rete. Si registra solo in HTTPS (produzione) o con ?sw per provarlo:
// in locale no, così lo sviluppo vede sempre i file nuovi.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]sw(=|&|$)/.test(location.search))) {
  const registra = () => navigator.serviceWorker.register('sw.js').catch(() => { /* senza service worker l'app funziona uguale */ });
  // i moduli finiscono di caricarsi anche dopo l'evento load: se la pagina è già completa si registra subito
  if (document.readyState === 'complete') registra(); else window.addEventListener('load', registra);
}
