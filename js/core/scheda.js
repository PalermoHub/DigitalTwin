import { allineaPadding, calcolaPadding, zoomPerCerchio } from './padding-mappa.js';
import { unisci, sezioniConRitardo, testoContesto, titoloScheda, tabScheda, tabDedicato, NOTA_LEGALE, MANCANTE } from './scheda-modello.js';
import { applicaPreferenze, registraVisti, leggiPreferenze, salvaPreferenze } from './scheda-preferenze.js';
import { svgIcona } from './icone.js';
import { segnala } from './pannello.js';
import { ZOOM_SCHEDA, urlDati } from './config.js';
import { liveZoomAttivo } from './live-zoom.js';
import { anelliDaZone, dentroAnello } from '../rndt/area.js';
import { sceltePerLayer, soloCliccato, evidenzia, cancellaEvidenza, evidenzaVicine } from './evidenza.js';
import { featureVicine } from './scheda-util.js';
import { el, icona, sincronizzaStrato, acceseDaScheda, spegniStratiDaScheda, creaInterruttoreStrato, creaPulsanteBordi, disegnaSezione } from './scheda-disegno.js';
import { ICONA_INGRANAGGIO, ICONA_X, creaPannelloPreferenze } from './scheda-pannello-preferenze.js';
import { t as tr, tl } from './i18n.js';
import { urbanisticaAttiva } from './scheda-pdf-modello.js';
import { conAvvisoStampa } from './avviso-attesa.js';
import { mostraCerchio, nascondiCerchio } from './cerchio-raggio.js';
import { raggioVicini, cerchioVisibile, EVENTO_RAGGIO } from './raggio-vicini.js';
import { inModoEmergenza, moduliAlClic } from './modo-emergenza.js';
import { ICONE_RAIL } from './rail.js';
import { paroleScheda } from './scheda-parole.js';
import { creaGrafo3D } from '../flussi/grafo3d.js';
import { nodiSchede } from './scheda-grafo-nodi.js';
import { analisiParticella } from '../layers/scheda-particella-analisi.js';

const R = 4; // tolleranza in pixel attorno al clic

// Indirizzo condivisibile: la posizione cliccata e la scheda attiva stanno nella query (la vista della mappa è già nell'hash).
function aggiornaUrl(lngLat, tab) {
  try {
    const u = new URL(location.href);
    if (lngLat) {
      u.searchParams.set('scheda', `${lngLat.lat.toFixed(5)},${lngLat.lng.toFixed(5)}`);
      if (tab) u.searchParams.set('tab', tab);
    } else { u.searchParams.delete('scheda'); u.searchParams.delete('tab'); }
    history.replaceState(history.state, '', u);
  } catch { /* contesti senza history: nessun link condivisibile */ }
}

const ICONA_COPIA = svgIcona('copia', 18);
const ICONA_OK = svgIcona('seggio', 18);
const ICONA_STAMPA = svgIcona('stampa', 18);

function copiaTesto(testo) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(testo);
  const t = document.createElement('textarea');
  t.value = testo;
  document.body.append(t);
  t.select();
  document.execCommand('copy');
  t.remove();
  return Promise.resolve();
}

// Le frecce avanti/indietro di una scheda stanno sotto al dito: la scheda nuova si scorre in modo che la sua barra resti alla stessa altezza di prima
const altezzaBarra = contenitore => {
  const barra = contenitore.querySelector('.scheda-nav');
  const corpo = contenitore.querySelector('.scheda-corpo');
  return barra && corpo ? barra.getBoundingClientRect().top - corpo.getBoundingClientRect().top : null;
};
function rimettiBarra(contenitore, sopra) {
  const corpo = contenitore.querySelector('.scheda-corpo');
  const barra = corpo?.querySelector('.scheda-nav');
  if (barra) corpo.scrollTop += barra.getBoundingClientRect().top - corpo.getBoundingClientRect().top - sopra;
}

// Mirino sul punto interrogato: quattro angoli e una croce, nero con alone bianco per leggersi su ogni sfondo
function creaMirino() {
  const d = 'M6 22V6H22M34 6H50V22M50 34V50H34M22 50H6V34M28 2V54M2 28H54';
  const e = document.createElement('div');
  e.className = 'mirino';
  e.innerHTML = `<svg viewBox="0 0 56 56" width="40" height="40" aria-hidden="true" fill="none" stroke-linecap="butt">
    <path d="${d}" stroke="#fff" stroke-width="7" stroke-opacity=".85"/>
    <path d="${d}" stroke="#000" stroke-width="3"/></svg>`;
  return e;
}

function mostra(contenitore, lngLat, dati, chiusura, adattaVista, pref, tabIniziale = null, map = null) {
  apriSezioneCorrente = () => {};
  grafoScheda?.distruggi();
  grafoScheda = null;
  const { contesto, sezioni, legale } = dati;
  let corrente = dati; // le sezioni RNDT arrivano dopo: `aggiungi` le fonde qui e ridisegna il corpo
  const titoloTesto = titoloScheda(sezioni);
  const titolo = el('h2', null, titoloTesto);
  const x = el('button', 'scheda-x');
  x.type = 'button';
  x.title = tr('scheda.chiudiEsc');
  x.setAttribute('aria-label', tr('scheda.chiudi'));
  x.innerHTML = ICONA_X;
  x.addEventListener('click', chiusura);
  // su mobile la scheda è un foglio basso: il pulsante la porta a tutto schermo per leggerla meglio
  const espandi = el('button', 'scheda-espandi');
  espandi.type = 'button';
  const ALT = ['peek', 'meta', 'pieno'];
  const maniglia = el('button', 'scheda-maniglia');
  maniglia.type = 'button';
  maniglia.setAttribute('aria-label', tr('scheda.altezza'));
  maniglia.append(el('i'));
  const imposta = alt => { contenitore.dataset.altezza = alt; contenitore.classList.toggle('scheda-piena', alt === 'pieno'); };
  imposta(inModoEmergenza() ? 'pieno' : 'meta'); // in modalità emergenza (telefono) la scheda dell'area si apre a tutta altezza
  let y0 = 0, mosso = false;
  maniglia.addEventListener('pointerdown', e => { y0 = e.clientY; mosso = false; });
  maniglia.addEventListener('pointerup', e => {
    const dy = e.clientY - y0;
    if (Math.abs(dy) < 30) return;
    mosso = true;
    imposta(ALT[Math.max(0, Math.min(2, ALT.indexOf(contenitore.dataset.altezza) + (dy < 0 ? 1 : -1)))]);
    adattaVista();
  });
  maniglia.addEventListener('click', () => {
    if (mosso) { mosso = false; return; }
    imposta(ALT[(ALT.indexOf(contenitore.dataset.altezza) + 1) % 3]);
    adattaVista();
  });
  // il pannello conosce anche le sezioni di questa scheda: le registra prima di elencarle
  pref.scrivi(registraVisti(pref.leggi(), sezioni));
  const piede = el('footer', 'scheda-piede');
  // visibile solo in stampa, sempre, anche se la nota legale è nascosta dalle preferenze
  const disclaimer = el('p', 'scheda-disclaimer', DISCLAIMER_STAMPA);
  // Schede (tab) per argomento: l'ordine è la gerarchia delle informazioni, dal luogo cliccato ai dati di contesto.
  const SCHEDE = [['luogo', tr('scheda.tab.luogo')], ['walkably', tr('scheda.tab.walkably')], ['strumenti', tr('scheda.tab.strumenti')], ['mercato', tr('scheda.tab.mercato')], ['popolazione', tr('scheda.tab.popolazione')], ['terreno', tr('scheda.tab.terreno')], ['servizi', tr('scheda.tab.servizi')], ['pnrr', tr('scheda.tab.pnrr')], ['opere', tr('scheda.tab.opere')], ['piano', tr('scheda.tab.piano')], ['pronto-soccorso', tr('scheda.tab.prontoSoccorso')], ['strade', tr('scheda.tab.strade')], ['rndt', tr('scheda.tab.rndt')]];
  const tabDi = tabScheda;
  const tabs = el('div', 'scheda-tabs');
  const prev = el('button', 'scheda-tabs-freccia', '\u2039');
  const next = el('button', 'scheda-tabs-freccia', '\u203a');
  prev.type = next.type = 'button';
  prev.setAttribute('aria-label', tr('scheda.scorriSinistra'));
  next.setAttribute('aria-label', tr('scheda.scorriDestra'));
  const indice = el('nav', 'scheda-indice');
  indice.setAttribute('role', 'tablist');
  indice.setAttribute('aria-label', tr('scheda.argomenti'));
  // frecce, Home e Fine passano da una linguetta all'altra (come in ogni tablist)
  indice.addEventListener('keydown', e => {
    const tab = [...indice.querySelectorAll('[role=tab]')];
    const i = tab.indexOf(document.activeElement);
    if (i < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? tab.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tab.length) % tab.length;
    tab[j].focus();
    tab[j].click();
  });
  tabs.append(prev, indice, next);
  const frecce = () => {
    const troppo = indice.scrollWidth > indice.clientWidth + 1;
    prev.hidden = next.hidden = !troppo;
    prev.disabled = indice.scrollLeft <= 0;
    next.disabled = indice.scrollLeft + indice.clientWidth >= indice.scrollWidth - 1;
  };
  prev.addEventListener('click', () => indice.scrollBy({ left: -140, behavior: 'smooth' }));
  next.addEventListener('click', () => indice.scrollBy({ left: 140, behavior: 'smooth' }));
  indice.addEventListener('scroll', frecce);
  indice.addEventListener('wheel', e => {
    if (indice.scrollWidth <= indice.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    indice.scrollLeft += e.deltaY;
    e.preventDefault();
  }, { passive: false });
  const corpo = el('div', 'scheda-corpo');
  // Grafo 3D della scheda: una voce per card/sezione, cliccabile per aprire il tab.
  const grafoBox = el('section', 'scheda-grafo');
  const grafoTesta = el('div', 'scheda-grafo-testa');
  grafoTesta.append(el('h3', null, tr('scheda.grafo.titolo')));
  grafoTesta.title = tr('scheda.grafo.nota');
  const grafoAzioni = el('div', 'scheda-grafo-azioni');
  const grafoFinestra = el('button', 'scheda-grafo-toggle', tr('scheda.grafo.finestra'));
  grafoFinestra.type = 'button';
  grafoFinestra.title = tr('scheda.grafo.finestra.tip');
  grafoFinestra.setAttribute('aria-label', tr('scheda.grafo.finestra.tip'));
  grafoFinestra.addEventListener('click', apriGrafoInFinestra);
  const grafoToggle = el('button', 'scheda-grafo-toggle', tr('scheda.grafo.mostra'));
  grafoToggle.type = 'button';
  grafoToggle.setAttribute('aria-expanded', 'false');
  grafoAzioni.append(grafoFinestra, grafoToggle);
  grafoTesta.append(grafoAzioni);
  const grafoTela = el('div', 'scheda-grafo-tela');
  const grafoCanvas = el('canvas', 'scheda-grafo-canvas');
  grafoCanvas.tabIndex = 0;
  grafoCanvas.setAttribute('aria-label', tr('scheda.grafo.aria'));
  grafoTela.append(grafoCanvas);
  const grafoNota = el('p', 'scheda-grafo-nota', tr('scheda.grafo.nota'));
  grafoBox.append(grafoTesta, grafoTela, grafoNota);
  let grafoVisibile = true; // sempre aperto quando la scheda si apre
  let grafoScelto = null;
  let ramoAperto = null; // il tab di cui il grafo mostra le schede: all'inizio solo i tab, il clic apre il ramo
  const mostraGrafo = visibile => {
    grafoVisibile = visibile;
    grafoTela.hidden = !visibile;
    grafoNota.hidden = !visibile;
    grafoToggle.textContent = tr(visibile ? 'scheda.grafo.nascondi' : 'scheda.grafo.mostra');
    grafoToggle.setAttribute('aria-expanded', String(visibile));
  };
  mostraGrafo(grafoVisibile);
  let grafoDisponibile = false;
  nascondiGrafoCorrente = () => { grafoBox.hidden = true; };
  ripristinaGrafoCorrente = () => {
    if (!grafoBox.isConnected || !grafoDisponibile) return;
    grafoBox.hidden = false;
    mostraGrafo(true);
    grafoScheda?.aggiorna({});
  };
  grafoToggle.addEventListener('click', () => {
    mostraGrafo(!grafoVisibile);
    if (grafoVisibile) grafoScheda?.aggiorna({});
  });
  let attiva = tabIniziale ?? new URLSearchParams(location.search).get('tab'); // il tab chiesto da uno strato vince su quello ricordato
  let sezioniVisibili = []; // ultimo modello mostrato, per ridisegnare una scheda nel dialogo del catasto
  const TITOLI_SUNTO = { mercato: () => tr('scheda.suntoMercato') }; // titolo sopra il riepilogo, dove serve
  let sunti = new Map(); // riepilogo in testa a certe schede: id -> celle { valore, chiave }
  // «Scarica scheda PDF»: nel tab Strumenti urbanistici, finché è acceso uno strato del percorso Urbanistica
  let pulsantePdf = null;
  const sincronizzaPdf = () => {
    if (pulsantePdf) pulsantePdf.hidden = attiva !== 'strumenti' || !urbanisticaAttiva();
    piede.hidden = ![...piede.children].some(c => !c.hidden);
  };
  ascoltoStrati?.abort(); // un solo ascolto per volta: quello della scheda aperta
  ascoltoStrati = new AbortController();
  document.addEventListener('change', e => { if (e.target?.id?.startsWith('strato-')) sincronizzaPdf(); }, { signal: ascoltoStrati.signal });
  const mostraTab = id => {
    attiva = id;
    aggiornaUrl(lngLat, id);
    for (const sz of corpo.querySelectorAll('.scheda-sez')) sz.hidden = sz.dataset.tab !== id;
    for (const b of indice.children) {
      b.setAttribute('aria-selected', String(b.dataset.tab === id));
      if (b.dataset.tab === id) indice.scrollTo({ left: Math.max(0, b.offsetLeft - 24), behavior: 'smooth' });
    }
    for (const l of piede.querySelectorAll('.scheda-link')) l.hidden = l.dataset.tab !== id;
    sincronizzaPdf();
    for (const x of corpo.querySelectorAll('.scheda-sunto, .scheda-sunto-titolo')) x.remove();
    const celle = sunti.get(id);
    if (celle) {
      const box = el('div', 'scheda-sunto');
      for (const c of celle) {
        const cella = el('div');
        cella.append(el('b', null, c.valore), el('span', null, tl(c.chiave)));
        box.append(cella);
      }
      corpo.prepend(...(TITOLI_SUNTO[id] ? [el('h3', 'scheda-sunto-titolo', TITOLI_SUNTO[id]()), box] : [box]));
    }
    corpo.scrollTop = 0;
  };
  // Un clic su un nodo apre il tab della scheda e lo mette in evidenza; un secondo clic sullo stesso nodo
  // (o uno sul centro) toglie l'evidenza: il grafo torna com'era, senza cambiare tab.
  const ripristinaGrafo = () => {
    grafoScelto = null;
    ramoAperto = null;
    aggiornaGrafo({ sezioni: sezioniVisibili }); // richiude il ramo aperto
    grafoScheda?.aggiorna({ selezione: null });
    grafoPopup?.aggiorna({ selezione: null });
  };
  // La scheda completa della particella si mostra dentro la scheda del luogo, nel tab Strumenti urbanistici.
  // Se la scheda è nata con gli strati dell'urbanistica spenti l'analisi non c'è: la si calcola qui
  // (i livelli di interrogazione catasto-hit e prg-*-hit sono sempre disegnati), così il nodo mostra
  // sempre la stessa scheda che si vede con lo strato Catasto acceso.
  const completaSezione = sezione => {
    if (sezione.gruppi.some(g => g.titolo === 'Analisi della particella')) return sezione; // i18n-ok: titolo del modello dati
    const righe = sezione.gruppi.flatMap(g => g.righe);
    const valore = nome => righe.find(r => r.etichetta === nome)?.valore;
    const foglio = valore('Foglio');
    const particella = valore('Particella');
    const analisi = map && foglio != null && particella != null
      ? analisiParticella(map, foglio, particella, { forzata: true }) : null;
    if (!analisi) return sezione;
    return {
      ...sezione,
      gruppi: [
        ...sezione.gruppi,
        ...(analisi.gruppo ? [analisi.gruppo] : []),
        ...(analisi.extra?.particella ?? []),
      ],
      nota: [sezione.nota, analisi.nota].filter(Boolean).join(' ') || undefined,
      ...(analisi.dinamico ? { dinamico: analisi.dinamico, dinamicoEsteso: true } : {}),
    };
  };
  const apriSezione = id => {
    if (!id) return;
    if (id === 'e') {
      ripristinaGrafo();
      corpo.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    // sez:<tab>:<chiave> è una scheda dentro un tab: il catasto in Strumenti urbanistici
    const sezione = id.startsWith('sez:') ? id.split(':') : null;
    const tab = sezione ? sezione[1] : id.startsWith('tab:') ? id.slice(4) : null;
    if (!tab) return;
    if (id === grafoScelto && attiva === tab) { ripristinaGrafo(); return; }
    indice.querySelector(`[data-tab="${CSS.escape(tab)}"]`)?.click();
    grafoScelto = id;
    ramoAperto = tab;
    aggiornaGrafo({ sezioni: sezioniVisibili }); // apre il ramo del tab: le sue schede compaiono attorno al nodo
    grafoScheda?.aggiorna({ selezione: id });
    grafoPopup?.aggiorna({ selezione: id });
    if (sezione) {
      const chiave = sezione.slice(2).join(':');
      const modello = sezioniVisibili.find(s => String(s.chiave) === chiave);
      if (modello) {
        const completa = completaSezione(modello);
        if (completa !== modello) {
          // il modello della scheda si aggiorna: il tab resta coerente anche ai ridisegni successivi
          corrente = { ...corrente, sezioni: corrente.sezioni.map(s => (String(s.chiave) === chiave ? completa : s)) };
          aggiorna();
        }
        // niente popup: la scheda completa sta nel tab, con i dettagli accesi e il grafo che lascia il posto
        corpo.querySelector('.scheda-dettagli[aria-checked="false"]')?.click();
        indice.querySelector(`[data-tab="${CSS.escape(tab)}"]`)?.click();
        mostraGrafo(false);
        const scelta = [...corpo.querySelectorAll('.scheda-sez')]
          .find(sz => sz.dataset.chiave === chiave && sz.dataset.tab === tab);
        if (scelta) {
          scelta.open = true;
          const cima = scelta.getBoundingClientRect().top - corpo.getBoundingClientRect().top + corpo.scrollTop - 8;
          corpo.scrollTo({ top: Math.max(0, cima), behavior: 'smooth' });
        }
        return;
      }
    }
    corpo.scrollTo({ top: 0, behavior: 'smooth' });
  };
  apriSezioneCorrente = apriSezione;

  const aggiornaGrafo = visibili => {
    const centro = titoloTesto === tr('scheda.titoloGenerico') ? tr('scheda.tab.luogo') : titoloTesto;
    const nodi = [{ id: 'e', etichetta: tl(centro), categoria: 'centro', colore: '#e8edf5', valore: 1 }];
    const archi = [];
    const categorie = new Set(['centro']);
    const perTab = new Map();
    for (const s of visibili.sezioni) {
      const tab = tabDi(+s.peso, s.chiave);
      perTab.set(tab, (perTab.get(tab) ?? 0) + 1);
    }
    for (const [tab, n] of perTab) {
      const nome = SCHEDE.find(([id]) => id === tab)?.[1] ?? tab;
      categorie.add(tab);
      nodi.push({
        id: `tab:${tab}`, etichetta: `${nome}${n > 1 ? ` · ${n}` : ''}`,
        categoria: tab, colore: COLORE_TAB[tab] ?? '#9aa3ad', valore: n,
      });
      archi.push({ da: 'e', a: `tab:${tab}`, peso: n, colore: COLORE_TAB[tab] ?? '#9aa3ad' });
    }
    // Ogni scheda del luogo è un nodo figlio del suo tab: uffici, monumenti, fermate, colonnine, OMI, catasto…
    // (comprese quelle dei punti nei dintorni, che la scheda ha già raccolto nel raggio scelto).
    // Il clic apre il tab e la sezione: è lo stesso percorso del catasto, valido per ogni chiave.
    const figli = nodiSchede(visibili.sezioni, { tabDi, coloreTab: COLORE_TAB, coloreCatasto: COLORE_CATASTO, titoloCatasto: tr('scheda.grafo.catasto'), tradotto: tl, aperto: ramoAperto, altre: n => tr('scheda.grafo.altre', { n }) });
    nodi.push(...figli.nodi);
    archi.push(...figli.archi);
    if (grafoScelto && !nodi.some(n => n.id === grafoScelto)) grafoScelto = null;
    popupDati = { nodi, archi, accese: categorie, nome: tl(titoloTesto === tr('scheda.titoloGenerico') ? tr('scheda.tab.luogo') : titoloTesto) };
    if (popupNome) popupNome.textContent = popupDati.nome;
    if (grafoInFinestra) {
      if (grafoPopup) grafoPopup.aggiorna(popupDati);
      return;
    }
    if (!grafoScheda) {
      grafoScheda = creaGrafo3D(grafoCanvas, {
        nodi, archi, accese: categorie, selezione: grafoScelto,
        movimento: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        onScelta: apriSezione,
      });
    } else {
      grafoScheda.aggiorna({ nodi, archi, accese: categorie, selezione: grafoScelto });
    }
    if (grafoPopup) grafoPopup.aggiorna(popupDati);
  };

  const aggiorna = () => {
    const visibili = applicaPreferenze(corrente, pref.leggi());
    sezioniVisibili = visibili.sezioni;
    corpo.replaceChildren(...visibili.sezioni.map(disegnaSezione));
    if (!visibili.sezioni.length) corpo.append(el('p', 'scheda-vuota', tr('scheda.tuttoNascosto')));
    grafoDisponibile = visibili.sezioni.length >= 2;
    grafoBox.hidden = grafoInFinestra || !grafoDisponibile;
    if (grafoInFinestra || grafoDisponibile) aggiornaGrafo(visibili);
    // ogni pulsante di approfondimento resta legato al tab della sua sezione: compare solo lì
    const visti = new Set(); // lo stesso indirizzo (es. più zone OMI) compare una volta sola per tab
    const links = [...corpo.querySelectorAll('.scheda-link')].filter(l => {
      if (l.classList.contains('scheda-link-primario')) return false; // resta nella sua sezione
      const sz = l.closest('.scheda-sez');
      l.dataset.tab = tabDi(+sz.dataset.peso, sz.dataset.chiave);
      const k = `${l.dataset.tab}|${l.href}`;
      return !visti.has(k) && visti.add(k) || l.remove();
    });
    piede.replaceChildren(...links);
    pulsantePdf = el('button', 'scheda-link scheda-pdf');
    pulsantePdf.type = 'button';
    pulsantePdf.dataset.tab = 'strumenti';
    pulsantePdf.append(icona('stampa'), el('span', null, tr('schedaPdf.pulsante')));
    pulsantePdf.addEventListener('click', () => document.dispatchEvent(new CustomEvent('scheda:pdf', { detail: { sezioni: corrente.sezioni, titolo: titoloTesto, coordinate: `${lngLat.lat.toFixed(5)}° N, ${lngLat.lng.toFixed(5)}° E`, contesto: testoContesto(contesto) } })));
    piede.append(pulsantePdf);
    if (visibili.legale) piede.append(el('p', 'scheda-nota scheda-legale', NOTA_LEGALE));
    sincronizzaPdf();
    // riepilogo in testa a Mercato, Popolazione e Terreno: tre valori chiave della prima sezione
    sunti = new Map();
    for (const sez of visibili.sezioni) {
      const id = tabDi(sez.peso, sez.chiave);
      if (!['mercato', 'popolazione', 'terreno'].includes(id) || sunti.has(id)) continue;
      const daAccordion = sez.accordion?.elementi?.filter(x => x.anteprima).slice(0, 3).map(x => ({ valore: x.anteprima, chiave: x.titolo }));
      const celle = daAccordion?.length ? daAccordion
        : sez.gruppi.flatMap(g => g.righe).filter(r => r.valore && r.valore !== MANCANTE && String(r.valore).length <= 10 && !/codice|^id\b|sezione/i.test(r.etichetta))
          .slice(0, 3).map(r => ({ valore: String(r.valore), chiave: r.etichetta }));
      if (celle.length) sunti.set(id, celle);
    }
    for (const sz of corpo.querySelectorAll('.scheda-sez')) sz.dataset.tab = tabDi(+sz.dataset.peso, sz.dataset.chiave);
    // Strumenti urbanistici: l'edificio (duplicato da Luogo) apre il tab, poi catasto, zonizzazione, vincoli del PRG, PAI e incendi
    const edificio = corpo.querySelector('.scheda-sez[data-peso="30"]');
    if (edificio) {
      const copia = edificio.cloneNode(true);
      copia.dataset.tab = 'strumenti';
      corpo.append(copia);
    }
    const ordine = sz => (sz.dataset.peso === '30' ? 0 : sz.dataset.peso === '20' ? 1 : sz.dataset.peso === '40' ? 2 : sz.dataset.peso === '50' ? 3 : String(sz.dataset.chiave).startsWith('pai:') ? 4 : 5);
    const strumenti = [...corpo.querySelectorAll('.scheda-sez')].filter(sz => sz.dataset.tab === 'strumenti').sort((a, b) => ordine(a) - ordine(b));
    corpo.append(...strumenti);
    if (edificio) corpo.prepend(edificio); // anche in Luogo l'edificio è la prima informazione
    corpo.prepend(...corpo.querySelectorAll('.scheda-sez[data-peso="1"]')); // tranne lo strato che il clic ha cercato (peso 1, es. l'area del Piano di emergenza)
    const sezioni = [...corpo.querySelectorAll('.scheda-sez')];
    for (const sz of sezioni) if (sz.dataset.strato) {
      const vai = sz.dataset.vai ? JSON.parse(sz.dataset.vai) : null;
      const extra = sz.querySelector('.scheda-sez-extra');
      extra.append(creaInterruttoreStrato(sz.dataset.strato, vai));
      if (vai) extra.append(creaPulsanteBordi(vai));
    }
    for (const t of corpo.querySelectorAll('.scheda-tipo[data-strato]')) t.querySelector(':scope > summary').append(creaInterruttoreStrato(t.dataset.strato));
    const presenti = SCHEDE.filter(([id]) => sezioni.some(sz => sz.dataset.tab === id));
    indice.replaceChildren(...presenti.map(([id, nome]) => {
      const b = el('button', null, nome);
      const n = sezioni.filter(sz => sz.dataset.tab === id).length;
      if (n > 1) b.append(el('span', 'scheda-tab-n', String(n)));
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.dataset.tab = id;
      b.addEventListener('click', () => mostraTab(id));
      return b;
    }));
    tabs.hidden = presenti.length < 2;
    if (presenti.length < 2) sezioni.forEach(sz => { sz.hidden = false; });
    else mostraTab(presenti.some(([id]) => id === attiva) ? attiva : presenti[0][0]);
    requestAnimationFrame(frecce);
    // il Chat bot riassume la scheda: gli arriva il modello con le sezioni visibili
    document.dispatchEvent(new CustomEvent('scheda:sunto', { detail: { sezioni: visibili.sezioni } }));
  };
  const pannelloPref = creaPannelloPreferenze(pref, aggiorna);
  const personalizza = el('button', 'scheda-personalizza');
  personalizza.type = 'button';
  personalizza.title = tr('scheda.personalizza');
  personalizza.setAttribute('aria-label', tr('scheda.personalizza.aria'));
  personalizza.setAttribute('aria-expanded', 'false');
  personalizza.innerHTML = ICONA_INGRANAGGIO;
  personalizza.addEventListener('click', () => {
    pannelloPref.hidden = !pannelloPref.hidden;
    personalizza.setAttribute('aria-expanded', String(!pannelloPref.hidden));
  });
  const annuncio = el('p', 'solo-lettori', tr('scheda.aperta', { titolo: titoloTesto }));
  annuncio.setAttribute('role', 'status');
  const azioni = el('div', 'scheda-azioni');
  const azione = (classe, titolo, icona, fn) => {
    const b = el('button', 'scheda-azione ' + classe);
    b.type = 'button';
    b.title = titolo;
    b.setAttribute('aria-label', titolo);
    b.innerHTML = icona;
    b.addEventListener('click', () => fn(b));
    return b;
  };
  const copia = azione('scheda-copia', tr('scheda.copia'), ICONA_COPIA, async b => {
    const part = sezioni.find(sz => sz.chiave === 'particella')?.gruppi.flatMap(g => g.righe) ?? [];
    const v = nome => part.find(r => r.etichetta === nome)?.valore;
    const righe = [titoloTesto, `${lngLat.lat.toFixed(5)}, ${lngLat.lng.toFixed(5)}`];
    if (v('Foglio') && v('Particella')) righe.push(tr('scheda.copia.catasto', { foglio: v('Foglio'), particella: v('Particella') }));
    await copiaTesto(righe.join('\n'));
    b.innerHTML = ICONA_OK;
    b.title = tr('scheda.copiato');
    annuncio.textContent = tr('scheda.copiato.annuncio');
    setTimeout(() => { b.innerHTML = ICONA_COPIA; b.title = tr('scheda.copia'); annuncio.textContent = ''; }, 1600);
  });
  const stampa = azione('scheda-stampa', tr('scheda.stampa'), ICONA_STAMPA, () => document.dispatchEvent(new CustomEvent('scheda:stampa')));
  // Talia racconta il luogo in frasi semplici: il pannello di Talia si apre da app.js
  const talia = azione('scheda-talia', tr('parole.apri'), ICONE_RAIL.chatbot, () => document.dispatchEvent(new CustomEvent('talia:racconta', { detail: { luogo: titoloTesto, blocchi: paroleScheda(corrente.sezioni) } })));
  azioni.append(talia, copia, stampa, personalizza, x);
  const testata = el('header', 'scheda-intestazione');
  const riga = el('div', 'scheda-testata');
  riga.append(titolo, azioni);
  testata.append(riga, el('p', 'scheda-coordinate', `${lngLat.lat.toFixed(5)}° N, ${lngLat.lng.toFixed(5)}° E`));
  const testo = testoContesto(contesto);
  if (testo) testata.append(el('p', 'scheda-contesto', testo));
  testata.append(pannelloPref, tabs);
  testata.append(grafoBox);

  aggiorna();
  // annuncio breve per i lettori di schermo: la scheda intera non è una regione live
  contenitore.replaceChildren(maniglia, testata, corpo, piede, disclaimer, annuncio);
  contenitore.dataset.punto = `${lngLat.lng},${lngLat.lat}`; // per lo stralcio di mappa in stampa
  contenitore.hidden = false;
  const selezionato = indice.querySelector('[aria-selected="true"]'); // a scheda ancora scollegata le linguette non hanno posizione: ora la linguetta attiva si porta in vista
  if (selezionato) indice.scrollLeft = Math.max(0, selezionato.offsetLeft - 24);
  frecce();
  corpo.scrollTop = 0;
  adattaVista(lngLat); // la mappa si centra sul punto nella parte rimasta visibile
  return {
    aggiungi(nuovi) {
      const y = corpo.scrollTop;
      corrente = sezioniConRitardo(corrente, nuovi);
      aggiorna();
      corpo.scrollTop = y; // l'arrivo di una risposta non riporta in cima chi sta leggendo
    },
  };
}

// Il margine segue i pannelli (padding-mappa.js): il centro dello spostamento è il centro della parte visibile.
// `centro` = punto da portare lì; senza, si riallinea solo il margine. Con il cerchio dei vicini (`raggio` in metri) lo zoom lo
// inquadra per intero (barra strumenti in alto, ricerca in basso); senza, si avvicina a ZOOM_SCHEDA se serve.
// Lo zoom c'è solo con Live Zoom acceso: spento, il clic centra il punto e lascia lo zoom com'è.
const MARGINE_CERCHIO = { top: 70, right: 20, bottom: 90, left: 20 };
function adattaVistaMappa(map, centro, raggio, ancora = null) {
  if (!centro) return allineaPadding(map);
  let zoom = liveZoomAttivo() ? Math.max(map.getZoom(), ZOOM_SCHEDA) : map.getZoom();
  if (raggio && liveZoomAttivo()) {
    const tela = map.getContainer();
    const dimensioni = { larghezza: tela.clientWidth, altezza: tela.clientHeight };
    zoom = Math.min(zoomPerCerchio(dimensioni, calcolaPadding(document, tela, matchMedia('(max-width: 720px)').matches), MARGINE_CERCHIO, raggio, centro.lat), 18);
  }
  allineaPadding(map, { center: centro, ancora, zoom, duration: 600 });
}

// Prima il punto esatto; per i layer senza risultato, un riquadro di ±R pixel.
// almeno un livello disegnato di uno strato del modulo è visibile
const stratoAcceso = (map, m) => (m.strati ?? []).some(st => (st.layers ?? []).some(id => map.getLayer(id) && map.getLayoutProperty(id, 'visibility') === 'visible'));

function trovaFeature(map, punto, layers) {
  let trovati = map.queryRenderedFeatures(punto, { layers });
  const mancanti = layers.filter(id => !trovati.some(f => f.layer.id === id));
  if (mancanti.length) {
    const riquadro = [[punto.x - R, punto.y - R], [punto.x + R, punto.y + R]];
    trovati = trovati.concat(map.queryRenderedFeatures(riquadro, { layers: mancanti }));
  }
  return trovati;
}

// ritaglia la mappa visibile attorno al punto cliccato e lo cerchia (il canvas ha la risoluzione del dispositivo)
function stralcioConCerchio(map, punto) {
  const sorgente = map.getCanvas();
  const [lng, lat] = (punto ?? '').split(',').map(Number);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return sorgente.toDataURL('image/png');
  const k = sorgente.width / sorgente.clientWidth;
  const p = map.project([lng, lat]);
  const px = p.x * k, py = p.y * k;
  const w = sorgente.width, h = Math.min(sorgente.height, Math.round(w / 2));
  const y0 = Math.max(0, Math.min(sorgente.height - h, Math.round(py - h / 2)));
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const g = out.getContext('2d');
  g.drawImage(sorgente, 0, y0, w, h, 0, 0, w, h);
  const r = h * 0.3, y = py - y0;
  // fuori dalla lente la mappa è attenuata, così il punto risalta
  g.fillStyle = 'rgba(255,255,255,.5)';
  g.beginPath(); g.rect(0, 0, w, h); g.arc(px, y, r, 0, 2 * Math.PI, true); g.fill('evenodd');
  // manico della lente, in basso a destra
  const d = Math.SQRT1_2, m0 = [px + r * d, y + r * d], m1 = [px + r * (1 + 0.75) * d, y + r * (1 + 0.75) * d];
  g.lineCap = 'round';
  for (const [spessore, colore] of [[16 * k, '#fff'], [10 * k, '#d6246e']]) {
    g.lineWidth = spessore; g.strokeStyle = colore;
    g.beginPath(); g.moveTo(...m0); g.lineTo(...m1); g.stroke();
  }
  g.lineWidth = 9 * k; g.strokeStyle = '#fff';
  g.beginPath(); g.arc(px, y, r, 0, 2 * Math.PI); g.stroke();
  g.lineWidth = 5 * k; g.strokeStyle = '#d6246e';
  g.beginPath(); g.arc(px, y, r, 0, 2 * Math.PI); g.stroke();
  g.fillStyle = '#d6246e';
  g.beginPath(); g.arc(px, y, 4 * k, 0, 2 * Math.PI); g.fill();
  return out.toDataURL('image/png');
}

const DISCLAIMER_STAMPA = tr('scheda.disclaimer');

let richiestaLuogo = 0;
let ascoltoStrati = null;
let grafoScheda = null; // motore del grafo 3D della scheda aperta
if (typeof window !== 'undefined') window.dtSchedaGrafo = () => grafoScheda?.scelte() ?? [];
const COLORE_TAB = {
  luogo: '#d6283c', walkably: '#16a085', strumenti: '#7a52c7', mercato: '#b8478f',
  popolazione: '#2f6fd6', terreno: '#8a6d4a', servizi: '#e08600', pnrr: '#0e8a9e',
  opere: '#b5651d', piano: '#178a63', 'pronto-soccorso': '#c46f00', strade: '#a23b72', rndt: '#6b7280',
};
const COLORE_CATASTO = '#2f9e44'; // il catasto ha un nodo suo dentro Strumenti urbanistici
let grafoPopup = null; // grafo nella finestra staccata
let grafoInFinestra = false;
let nascondiGrafoCorrente = () => {};
let ripristinaGrafoCorrente = () => {};
let popupEl = null;
let popupCanvas = null;
let popupNome = null;
let popupDati = { nodi: [], archi: [], accese: new Set() };
let apriSezioneCorrente = () => {};

// Finestra staccata: si sposta trascinando la testata e si chiude solo dal suo pulsante.
function creaPopupGrafo() {
  if (popupEl) return popupEl;
  popupEl = el('div', 'scheda-grafo-popup');
  popupEl.hidden = true;
  popupEl.setAttribute('role', 'dialog');
  popupEl.setAttribute('aria-label', tr('scheda.grafo.titolo'));
  const testa = el('div', 'scheda-grafo-popup-testa');
  const icona = el('span', 'scheda-grafo-popup-icona');
  icona.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="2.4"/><circle cx="5" cy="6" r="1.7"/><circle cx="19" cy="6" r="1.7"/><circle cx="5" cy="18" r="1.7"/><circle cx="19" cy="18" r="1.7"/><path d="M6.4 7.2 10 10.5M17.6 7.2 14 10.5M6.4 16.8 10 13.5M17.6 16.8 14 13.5"/></svg>';
  const testoTitolo = el('div', 'scheda-grafo-popup-titolo');
  popupNome = el('span', 'scheda-grafo-popup-nome');
  testoTitolo.append(
    el('strong', null, tr('scheda.grafo.titolo')),
    popupNome,
    el('span', 'scheda-grafo-popup-sottotitolo', tr('scheda.grafo.sottotitolo')),
  );
  const chiudi = el('button', 'scheda-grafo-popup-chiudi', '×');
  chiudi.type = 'button';
  chiudi.title = tr('scheda.grafo.chiudi');
  chiudi.setAttribute('aria-label', tr('scheda.grafo.chiudi'));
  testa.append(icona, testoTitolo, chiudi);
  const tela = el('div', 'scheda-grafo-popup-tela');
  popupCanvas = el('canvas', 'scheda-grafo-canvas');
  popupCanvas.tabIndex = 0;
  popupCanvas.setAttribute('aria-label', tr('scheda.grafo.aria'));
  tela.append(popupCanvas);
  const piede = el('div', 'scheda-grafo-popup-piede');
  piede.append(el('span', null, tr('scheda.grafo.istruzioni')));
  const ricentra = el('button', 'scheda-grafo-popup-ricentra', tr('scheda.grafo.ricentra'));
  ricentra.type = 'button';
  ricentra.addEventListener('click', () => grafoPopup?.ricentra());
  piede.append(ricentra);
  popupEl.append(testa, tela, piede);
  document.body.append(popupEl);
  chiudi.addEventListener('click', () => {
    popupEl.hidden = true;
    grafoPopup?.distruggi();
    grafoPopup = null;
    grafoInFinestra = false;
    ripristinaGrafoCorrente();
  });
  let presa = null;
  testa.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    const r = popupEl.getBoundingClientRect();
    presa = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
    testa.setPointerCapture?.(e.pointerId);
  });
  testa.addEventListener('pointermove', e => {
    if (!presa) return;
    const left = Math.max(4, Math.min(window.innerWidth - popupEl.offsetWidth - 4, presa.left + e.clientX - presa.x));
    const top = Math.max(4, Math.min(window.innerHeight - popupEl.offsetHeight - 4, presa.top + e.clientY - presa.y));
    popupEl.style.left = `${left}px`;
    popupEl.style.top = `${top}px`;
  });
  testa.addEventListener('pointerup', () => { presa = null; });
  testa.addEventListener('pointercancel', () => { presa = null; });
  return popupEl;
}

function apriGrafoInFinestra() {
  const popup = creaPopupGrafo();
  popup.hidden = false;
  if (popupNome) popupNome.textContent = popupDati.nome ?? '';
  grafoInFinestra = true;
  nascondiGrafoCorrente();
  if (!grafoPopup) {
    grafoPopup = creaGrafo3D(popupCanvas, { ...popupDati, onScelta: id => apriSezioneCorrente(id) });
  } else {
    grafoPopup.aggiorna(popupDati);
  }
}

export function collegaScheda(map, moduli, contenitore, opzioni = {}) {
  const rndt = opzioni.rndt;
  // stampa: tutte le schede aperte e visibili; dopo, si torna alla scheda attiva
  window.addEventListener('beforeprint', () => {
    for (const sz of contenitore.querySelectorAll('.scheda-sez')) { sz.hidden = false; sz.open = true; }
  });
  window.addEventListener('afterprint', () => {
    contenitore.querySelector('.scheda-stralcio')?.remove();
    contenitore.querySelector('.scheda-indice [aria-selected="true"]')?.click();
  });
  // stralcio della mappa visualizzata: il canvas WebGL si legge solo subito dopo un render;
  // lo stralcio si legge subito dopo un render; scaduto il tempo si prosegue senza (null)
  const stralcioPronto = (tipo = 'image/png') => new Promise(ok => {
    let fatto = false;
    const leggi = () => {
      if (fatto) return;
      fatto = true;
      try {
        const png = stralcioConCerchio(map, contenitore.dataset.punto);
        if (tipo === 'image/png') return ok(png);
        const i = new Image();
        i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0); ok(c.toDataURL(tipo, 0.85)); };
        i.onerror = () => ok(null);
        i.src = png;
      } catch { ok(null); }
    };
    map.once('render', leggi);
    map.triggerRepaint();
    setTimeout(leggi, 1500);
  });
  // PDF della scheda urbanistica: jsPDF e il disegno si caricano qui, al primo clic
  document.addEventListener('scheda:pdf', async e => {
    try {
      await conAvvisoStampa(tr('schedaPdf.attesa'), async () => {
        // con la particella nei tile: mappa fuori schermo sul lotto evidenziato; altrimenti lo stralcio con il punto cerchiato
        const righe = e.detail.sezioni.find(x => x.chiave === 'particella')?.gruppi?.flatMap(g => g.righe) ?? [];
        const v = nome => righe.find(r => r.etichetta === nome)?.valore;
        const particella = async () => {
          if (!v('Foglio') || !v('Particella')) return null;
          try { return await (await import('./scheda-pdf-mappa.js')).mappaParticella(map, v('Foglio'), v('Particella')); } catch (err) { console.warn('Mappa della particella non creata', err); return null; } // i18n-ok: messaggio solo per la console
        };
        const [{ creaSchedaPdf, sezioniPdf }, lotto] = await Promise.all([import('./scheda-pdf.js'), particella()]);
        const immagine = lotto?.immagine ?? await stralcioPronto('image/jpeg');
        await creaSchedaPdf({ ...e.detail, sezioni: sezioniPdf(e.detail.sezioni), immagine, mappaLotto: !!lotto, area: lotto?.area ?? null, punto: contenitore.dataset.punto, avvertenza: DISCLAIMER_STAMPA });
      });
    } catch (err) { console.error('Scheda PDF non creata', err); segnala(tr('schedaPdf.errore')); } // i18n-ok: messaggio solo per la console
  });
  document.addEventListener('scheda:stampa', () => {
    let fatto = false;
    const stampa = async () => {
      if (fatto) return;
      fatto = true;
      try {
        const img = el('img', 'scheda-stralcio');
        img.alt = tr('scheda.stralcio');
        img.src = stralcioConCerchio(map, contenitore.dataset.punto);
        await img.decode(); // senza, la stampa parte prima che l'immagine sia pronta
        contenitore.querySelector('.scheda-intestazione')?.after(img);
      } catch { /* canvas non leggibile: si stampa senza stralcio */ }
      window.print();
    };
    map.once('render', stampa);
    map.triggerRepaint();
    setTimeout(stampa, 1500);
  });
  // il Chat bot porta alla scheda: tab e, se indicata, sezione (aperta e portata in vista)
  document.addEventListener('scheda:vai', e => {
    const { tab, chiave } = e.detail ?? {};
    contenitore.querySelector(`.scheda-indice [data-tab="${CSS.escape(String(tab))}"]`)?.click();
    const sez = [...contenitore.querySelectorAll('.scheda-sez')].find(x => x.dataset.chiave === chiave && !x.hidden);
    if (!sez) return;
    sez.open = true;
    sez.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  // il Chat bot apre la scheda di un oggetto trovato per nome: strato acceso, mappa sul punto, poi il clic che apre la scheda
  document.addEventListener('scheda:apri-luogo', e => {
    const { lon, lat, strato, zoom } = e.detail ?? {};
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
    const casella = strato && document.getElementById(`strato-${strato}`);
    if (casella && !casella.checked && !casella.disabled) { casella.checked = true; casella.dispatchEvent(new Event('change')); }
    const lngLat = new maplibregl.LngLat(lon, lat);
    const mio = ++richiestaLuogo; // una richiesta più recente annulla quella in corso
    let fatto = false;
    const clic = () => {
      if (fatto || mio !== richiestaLuogo) return;
      fatto = true;
      map.fire('click', { point: map.project(lngLat), lngLat, luogo: true }); // `luogo`: non è un punto scelto dall'utente
      document.dispatchEvent(new CustomEvent('scheda:mostra')); // il pannello della scheda torna davanti agli altri (Chat bot compreso)
    };
    // il clic parte a mappa ferma e con lo strato disegnato (idle); se la mappa era già lì, moveend può non scattare: c'è un tempo massimo
    const attendi = () => { if (map.isMoving()) map.once('moveend', attendi); else if (map.loaded()) setTimeout(clic, 150); else map.once('idle', () => setTimeout(clic, 150)); };
    map.flyTo({ center: lngLat, zoom: Math.max(zoom ?? 18, ZOOM_SCHEDA), duration: 600 });
    setTimeout(attendi, 700);
    setTimeout(clic, 4000);
  });
  // link condiviso: riapre la scheda nel punto indicato, dopo il primo caricamento dei dati
  const condiviso = new URLSearchParams(location.search).get('scheda');
  if (condiviso) {
    const [lat, lng] = condiviso.split(',').map(Number);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.once('idle', () => setTimeout(() => {
        const lngLat = new maplibregl.LngLat(lng, lat);
        map.fire('click', { point: map.project(lngLat), lngLat });
      }, 800));
    }
  }
  const conScheda = moduli.filter(m => m.scheda);
  // gli strati si accendono anche dal pannello: gli interruttori nella scheda aperta si riallineano
  document.addEventListener('change', e => {
    if (String(e.target.id).startsWith('strato-')) {
      if (!e.target.checked) acceseDaScheda.delete(e.target.id.slice(7)); // spento a mano: non va più spento alla chiusura
      contenitore.querySelectorAll('.scheda-strato:not(.scheda-bordi)').forEach(sincronizzaStrato);
    }
  });
  // le scelte sulle informazioni da mostrare stanno in memoria e, se il browser lo permette, in localStorage
  const archivio = (() => { try { return window.localStorage; } catch { return null; } })();
  let preferenze = leggiPreferenze(archivio);
  const pref = { leggi: () => preferenze, scrivi: p => { preferenze = p; return salvaPreferenze(archivio, p); } };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !contenitore.hidden) contenitore.querySelector('.scheda-x')?.click();
  });
  // cambiando il raggio dei vicini la scheda aperta si rifà sullo stesso punto (senza ripetere il clic a mano)
  let ultimoClic = null;
  let mirino = null;
  let attesaRaggio = null;
  document.addEventListener(EVENTO_RAGGIO, () => {
    clearTimeout(attesaRaggio);
    attesaRaggio = setTimeout(() => { if (ultimoClic && !contenitore.hidden) map.fire('click', { point: map.project(ultimoClic), lngLat: ultimoClic }); }, 120);
  });
  // i clic fuori dai confini del Comune non aprono la scheda; senza il confine (rete assente) si accettano tutti
  let anelli = [];
  fetch(urlDati('popolazione/confini_zone.json')).then(r => r.json()).then(z => { anelli = anelliDaZone(z); }).catch(() => {});
  map.on('click', async e => {
    if (window.dt?.clicRiservato?.(e)) return; // un layer sta aspettando un punto (es. «Dove arrivo», la zona in «Analizza il territorio»): la scheda non si apre
    // Fuori dal Comune si apre la scheda solo dei moduli che lo chiedono (`scheda.apertoFuoriComune(map, e)`, es. l'aeroporto di Punta Raisi e gli aerei in volo)
    const fuori = anelli.length > 0 && !anelli.some(a => dentroAnello([e.lngLat.lng, e.lngLat.lat], a));
    const emergenza = inModoEmergenza(); // telefono con il Piano di emergenza: la scheda è solo quella dell'area
    const moduliBase = moduliAlClic(conScheda, emergenza);
    const moduliClic = fuori ? moduliBase.filter(m => m.scheda.apertoFuoriComune?.(map, e)) : moduliBase;
    if (fuori && !moduliClic.length) {
      segnala(tr('scheda.fuoriComune'));
      return;
    }
    ultimoClic = e.lngLat;
    // `mantieniVista` (frecce avanti/indietro di una scheda): la scheda nuova si apre sullo stesso tab e alla stessa altezza di scorrimento di quella che sostituisce
    const vistaPrima = e.mantieniVista && !contenitore.hidden
      ? { tab: contenitore.querySelector('[role=tab][aria-selected="true"]')?.dataset.tab ?? null, sopra: altezzaBarra(contenitore) } : null;
    // i dati degli strati puntuali si scaricano in secondo piano: un clic arrivato prima li attende
    if (window.dt && window.dt.differitiPronti === false) await window.dt.differiti();
    const voci = [];
    const trovatiTutti = [];
    const viciniTutti = []; // punti dei dintorni (`scheda.vicini`): evidenziati ma non cambiano il tab né l'evidenza principale
    let tabIniziale = vistaPrima?.tab ?? null; // lo strato cliccato può chiedere il suo tab; solo per un clic vero (non per il ripristino da un link condiviso)
    // Un oggetto 3D sopra la mappa (es. l'edificio per piani, anche esploso) sta più in alto del terreno: e.lngLat è il punto
    // a terra dietro di lui. Lo strato che lo possiede dice dove sta l'oggetto, e la scheda (luogo, edificio, catasto…) si
    // apre lì; il suo strato si interroga invece al pixel cliccato.
    const sopra = moduliClic.map(m => ({ m, lngLat: m.scheda.puntoAlClic?.(map, e) })).find(x => x.lngLat);
    const lngLat = sopra?.lngLat ?? e.lngLat;
    const punto = sopra ? map.project(lngLat) : e.point;
    for (const m of moduliClic) {
      const layers = m.scheda.layers.filter(id => map.getLayer(id));
      if (!layers.length) continue;
      const esatti = trovaFeature(map, m === sopra?.m ? e.point : punto, layers);
      trovatiTutti.push(...esatti);
      // `scheda.vicini` ({ raggio, max }): il layer mostra anche i suoi punti nei dintorni del clic, a strato acceso o spento
      const vicini = m.scheda.vicini ? featureVicine(map, lngLat, layers, { ...m.scheda.vicini, raggio: raggioVicini() }, esatti) : [];
      viciniTutti.push(...vicini);
      const vociM = m.scheda.voci(esatti.concat(vicini), lngLat);
      // clic vero su un elemento di uno strato acceso: la scheda si apre sul tab dedicato (`scheda.tabAlClic` lo sceglie o lo esclude);
      // gli strati spenti, con i loro livelli trasparenti sempre interrogabili (terreno, edifici…), non rubano il tab
      if (esatti.length && e.originalEvent) tabIniziale ??= (m.scheda.tabAlClic ? m.scheda.tabAlClic(map) : stratoAcceso(map, m) ? tabDedicato(vociM) : null) ?? null;
      voci.push(...vociM);
    }
    // dalla vista «Strati in 3D» il clic dice quali strati ha toccato: la scheda si apre sul tab del primo che ha dati qui
    // (PRG e vincoli: «Strumenti urbanistici»)
    const daStrato = e.strati?.map(id => voci.find(v => v.strato === id)).find(Boolean);
    if (daStrato) tabIniziale = tabScheda(daStrato.peso, daStrato.chiave);
    const interrogabili = rndt && !fuori && !emergenza ? rndt.layerAlPunto(lngLat) : []; // i servizi RNDT valgono per il Comune
    if (interrogabili.length) voci.push(rndt.segnaposto()); // la scheda si apre subito: le risposte dei servizi arrivano dopo
    let raggioCerchio = null; // metri, se il cerchio dei vicini è in mappa
    // clic vero col mouse: il punto resta dov'è il puntatore. Si centra invece per i clic generati dal codice (frecce, link
    // condiviso, Talia), il cui punto può essere fuori vista, e sul telefono, dove il foglio della scheda lo coprirebbe.
    let ancora = e.originalEvent && !matchMedia('(max-width: 720px)').matches ? { lngLat, punto } : null;
    const adattaVista = centro => {
      adattaVistaMappa(map, centro, raggioCerchio, centro ? ancora : null);
      if (centro) ancora = null;
    };
    const chiudiScheda = () => { apriSezioneCorrente = () => {}; nascondiGrafoCorrente = () => {}; ripristinaGrafoCorrente = () => {}; grafoScheda?.distruggi(); grafoScheda = null; spegniStratiDaScheda(); aggiornaUrl(null); document.dispatchEvent(new CustomEvent('scheda:chiusa')); mirino?.remove(); mirino = null; contenitore.hidden = true; contenitore.classList.remove('scheda-piena'); cancellaEvidenza(map); nascondiCerchio(map); adattaVista(); };
    const dati = unisci(voci);
    if (!dati.sezioni.length) { // clic su un punto vuoto
      chiudiScheda();
      segnala(map.getZoom() < 14 ? tr('scheda.nessunDatoZoom') : tr('scheda.nessunDato'));
      return;
    }
    // I layer RNDT si interrogano subito, come i layer nativi (trovaFeature): scheda e evidenza adattano la vista della mappa
    // (con «riduci animazioni» attivo lo spostamento è immediato), e dopo non si saprebbe più cosa c'era sotto il clic.
    const risposte = interrogabili.length ? rndt.interroga(interrogabili, lngLat, punto, map.getZoom()) : null;
    const extra = [...voci.flatMap(v => v.evidenza ?? []), ...evidenzaVicine(viciniTutti)]; // luoghi vicini che un layer vuole vedere sulla mappa
    const base = soloCliccato(sceltePerLayer(trovatiTutti, lngLat));
    for (const m of conScheda) m.scheda.suEvidenza?.(base); // chi ridisegna l'evidenza dopo il clic (es. percorso di una linea) tiene anche questa
    const scelte = [...base, ...extra];
    // fuori dal Comune (terremoti, aerei, navi…) il cerchio non serve: l'oggetto cliccato è già evidenziato
    if (!fuori && cerchioVisibile() && conScheda.some(m => m.scheda.vicini)) { raggioCerchio = raggioVicini(); mostraCerchio(map, lngLat, raggioCerchio); } // il cerchio dei punti vicini, sotto all'evidenza
    else nascondiCerchio(map);
    evidenzia(map, scelte);
    document.dispatchEvent(new CustomEvent('scheda:evidenzia-gruppo', { detail: null })); // il vincolo scelto nella scheda precedente non vale più
    mirino?.remove();
    mirino = new maplibregl.Marker({ element: creaMirino() }).setLngLat(lngLat).addTo(map);
    // ogni Marker ascolta i clic della mappa (per il suo popup, che qui non c'è) leggendo `originalEvent.target`:
    // con i clic generati dal codice (frecce, link condiviso) andrebbe in errore
    map.off('click', mirino._onMapClick);
    const scheda = mostra(contenitore, lngLat, dati, chiudiScheda, adattaVista, pref, tabIniziale, map);
    if (vistaPrima?.sopra != null) rimettiBarra(contenitore, vistaPrima.sopra);
    if (risposte) {
      const punto = contenitore.dataset.punto;
      risposte.then(nuove => {
        if (contenitore.hidden || contenitore.dataset.punto !== punto) return; // la scheda ora è su un altro punto, o chiusa
        scheda.aggiungi(unisci(nuove));
      });
    }
  });
}
