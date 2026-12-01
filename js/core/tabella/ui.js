// js/core/tabella/ui.js
// Il cassetto «Tabella»: schede per layer, griglia, selezione di righe e colonne, export.
import { t, tl, tn } from '../i18n.js';
import { scarica as scaricaFile } from '../../geoimage/scarica.js';
import { SORGENTI, LIMITE_RIGHE, MAX_DOM, sincronizzaEsterne } from './sorgenti.js';
import { unisciColonne, preferenzeIniziali, applicaPreferenze, cella, taglia, ordina, filtra } from './modello.js';
import { nuovoStato, commutaRiga, tutte, nessuna, inverti, statoTutte, righeDaEsportare, commutaColonna, spostaColonna, colonneDaEsportare } from './selezione.js';
import { applicaCondizioni, OPERATORI } from './condizioni.js';
import { riepiloga } from './riepilogo.js';
import { csv, geojson, nomeFile } from './esporta.js';
import { attiva, leggiEsterni, leggiVista, caricaIntera, haIntera, righeIn, evidenziaRighe, cancellaEvidenza, vaiA, interaPronta, caricaInteraN, colonneIntere } from './mappa.js';
import { collegaStrumenti } from './strumenti.js';
import { svgTabella } from './icone.js';
import { collegamento } from '../url-sicuro.js';
import { coloriRisultati, COLONNE_SCALA, COLORE_SENZA_VALORE } from './colora.js';
import { interrogazioneEdifici3d, volumi3dAcceso } from '../colori-3d.js';

const CHIAVE_ALTEZZA = 'dt-tabella-altezza';
const CHIAVE_COLONNE = id => `dt-tabella-colonne-${id}`;
// il percorso passa da config.js (link pubblicati dal catalogo) solo quando serve: così il modulo si importa anche senza finestra
const leggiFile = file => import('../config.js').then(({ urlDati }) => fetch(urlDati(file))).then(r => r.json());
const RITARDO = 250; // ms: attende che la mappa si fermi prima di rileggere le feature
const RITARDO_COLORE = 600; // ms: oltre ai 200 ms del filtro, attende prima di ricolorire i volumi 3D
const ALTEZZA_MIN = 160;
const CAMPI_ELENCO = new Set(['civici', 'particelle', 'zone_prg', 'netto_storico', 'vincoli']); // per questi il riepilogo conta ogni voce
const FUNZIONI_CALCOLO = ['somma', 'media', 'min', 'max'];

const leggiLocale = k => { try { return window.localStorage.getItem(k); } catch { return null; } };
const scriviLocale = (k, v) => { try { window.localStorage.setItem(k, v); } catch { /* storage bloccato: la scelta non resta */ } };

const el = (tag, classe, testo) => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = testo;
  return e;
};
// Pulsante solo icona (stile barra QGIS): il nome per tutti è in aria-label e title.
const pulsanteIcona = (classe, icona, testo, azione) => {
  const b = el('button', classe);
  b.type = 'button';
  b.innerHTML = svgTabella(icona);
  b.setAttribute('aria-label', testo);
  b.title = testo;
  b.addEventListener('click', azione);
  return b;
};
const pulsante = (classe, testo, aria, azione) => {
  const b = el('button', classe, testo);
  b.type = 'button';
  if (aria) b.setAttribute('aria-label', aria);
  b.addEventListener('click', azione);
  return b;
};

// Firma di ciò che il cassetto mostra: se non cambia, ridisegnare non serve (e non rimette in moto la mappa).
export function firmaVista(stati, corrente, accesa = () => true) {
  const parti = [...stati].map(s => [s.sorgente.id, accesa(s) ? 1 : 0, s.troppe ? 1 : 0,
    s.sorgente.intera ? `${s.righe.length}:${caricaInteraN(s.sorgente)}` : s.righe.map(r => r.chiave).join(','),
    s.colonne.filter(c => c.visibile).map(c => c.campo).join(',')].join('|'));
  return [corrente, ...parti].join('#');
}
// Firma dell'evidenza sulla mappa: layer e righe selezionate.
export const firmaEvidenza = s => `${s.sorgente.id}|${s.righe.filter(r => s.sel.sel.has(r.chiave)).map(r => r.chiave).join(',')}`;

const STRATO_EDIFICI = 'edifici-hit';

// L'impronta dell'edificio sotto il puntatore: serve allo strumento «Clic» della scheda «Edifici e collegamenti»,
// le cui righe sono un punto interno all'edificio mentre sulla mappa si vede il poligono. I tile tagliano l'edificio
// a pezzi: si prendono tutti quelli in vista con lo stesso id, come `poligoniArea` fa per le aree (elenco di poligoni,
// ognuno coi suoi anelli). Senza edificio sotto il puntatore torna `[]`: il clic resta il riquadro di ±6 px.
export function areaEdificio(map, punto) {
  if (!map.getLayer?.(STRATO_EDIFICI)) return []; // strato non ancora aggiunto (o mappa non pronta): nessuna eccezione
  let sotto;
  let tutti;
  try {
    sotto = map.queryRenderedFeatures([punto.x, punto.y], { layers: [STRATO_EDIFICI] })[0];
    if (sotto?.id == null) return [];
    tutti = map.queryRenderedFeatures({ layers: [STRATO_EDIFICI] });
  } catch { return []; }
  return tutti.filter(f => f.id === sotto.id).flatMap(f => {
    if (f.geometry?.type === 'Polygon') return [f.geometry.coordinates];
    return f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates : [];
  });
}

export function collegaTabella(map, { pulsante: bottone }) {
  const schedaVuota = s => ({ sorgente: s, righe: [], colonne: [], sel: nuovoStato(), ordine: null, filtro: '', troppe: false, condizioni: [], riepilogo: null });
  const stato = new Map(SORGENTI.map(s => [s.id, schedaVuota(s)]));
  const accesa = s => attiva(map, s.sorgente);
  const esportazioni = new Map(); // pulsanti correnti, per aggiornare il conteggio senza ridisegnare la barra
  let corrente = SORGENTI[0].id;
  let criterio = []; // poligoni scelti sulla mappa; vuoto = si mostra la vista
  let livelloArea = 'quartiere';
  let messaggio = ''; // ultimo avviso degli strumenti
  let aperto = false;
  let rinvio = null;
  let ultimaFirma = null; // firma dell'ultimo disegno
  let ultimaEvidenza = null; // firma dell'ultima evidenza sulla mappa
  let dettagliAperti = false; // menu Colonne aperto
  let condizioniAperte = false; // menu Condizioni aperto
  let riepilogoAperto = false; // menu Riepiloga aperto
  let elementoConteggio = null; // «N righe su M» sempre visibile nella barra
  let badgeCondizioni = null; // numero di condizioni attive sul pulsante del menu
  let rigaAttiva = null; // riga con tabindex 0 (roving)
  const errori = new Set(); // sorgenti intere il cui caricamento è fallito (per riprovare)
  let rinvioFiltro = null; // ritardo del filtro di testo
  let coloraAttivo = false; // interruttore «Colora in mappa» (solo scheda edifici), spento in partenza
  let campoColore = null; // null = colore unico, altrimenti una colonna di COLONNE_SCALA
  let rinvioColore = null; // ritardo di sincronizzaColore
  let ultimaFirmaColore = null; // { campo, righe } dell'ultima ricoloritura: salta il ridisegno se non cambia
  let legendaColore = null; // legenda in #legende
  let legendaCorpo = null; // contenitore delle voci dinamiche della legenda

  // --- struttura ---
  const cassetto = el('section', 'tabella-dati');
  cassetto.id = 'tabella-dati';
  cassetto.tabIndex = -1; // riceve il focus se l'elemento attivo sparisce
  cassetto.hidden = true;
  cassetto.setAttribute('aria-label', t('tabella.titolo'));
  const maniglia = el('div', 'tabella-maniglia');
  maniglia.setAttribute('role', 'separator');
  maniglia.setAttribute('aria-orientation', 'horizontal');
  maniglia.setAttribute('aria-label', t('tabella.maniglia'));
  maniglia.tabIndex = 0;
  const testata = el('div', 'tabella-testata');
  testata.append(el('span', 'tabella-titolo', t('tabella.titolo')), pulsante('tabella-chiudi', '×', t('tabella.chiudi'), () => chiudi()));
  const schede = el('div', 'tabella-schede');
  schede.setAttribute('role', 'tablist');
  const barra = el('div', 'tabella-barra');
  const nota = el('p', 'tabella-nota');
  const corpo = el('div', 'tabella-corpo');
  const annuncio = el('div', 'solo-lettori');
  annuncio.setAttribute('aria-live', 'polite');
  cassetto.append(maniglia, testata, schede, barra, nota, corpo, annuncio);
  document.body.append(cassetto);

  // --- altezza ridimensionabile ---
  const impostaAltezza = px => {
    const h = Math.max(ALTEZZA_MIN, Math.min(px, window.innerHeight * 0.7));
    cassetto.style.height = `${h}px`;
    document.body.style.setProperty('--tabella-h', aperto ? `${h}px` : '0px');
    return h;
  };
  impostaAltezza(Number(leggiLocale(CHIAVE_ALTEZZA)) || 280);
  maniglia.addEventListener('pointerdown', e => {
    maniglia.setPointerCapture(e.pointerId);
    const muovi = ev => impostaAltezza(window.innerHeight - ev.clientY - (document.getElementById('app-footer')?.offsetHeight ?? 0));
    const fine = () => {
      maniglia.removeEventListener('pointermove', muovi);
      maniglia.removeEventListener('pointerup', fine);
      scriviLocale(CHIAVE_ALTEZZA, String(parseInt(cassetto.style.height, 10)));
    };
    maniglia.addEventListener('pointermove', muovi);
    maniglia.addEventListener('pointerup', fine);
  });
  maniglia.addEventListener('keydown', e => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const h = impostaAltezza(parseInt(cassetto.style.height, 10) + (e.key === 'ArrowUp' ? 24 : -24));
    scriviLocale(CHIAVE_ALTEZZA, String(h));
  });

  // --- preferenze delle colonne ---
  function lette(id) {
    try { return JSON.parse(leggiLocale(CHIAVE_COLONNE(id)) ?? 'null'); } catch { return null; }
  }
  const salvaColonne = s => scriviLocale(CHIAVE_COLONNE(s.sorgente.id), JSON.stringify(s.colonne));

  // --- lettura delle righe ---
  // Scarica il file `intera` solo quando serve: subito per le sorgenti sempre caricate, alla richiesta per `aRichiesta`.
  function caricaInteraSeServe(s) {
    const id = s.sorgente.id;
    if (!haIntera(s.sorgente)) return;
    if (s.sorgente.aRichiesta && s.sorgente.id !== corrente) return;
    caricaIntera(s.sorgente, leggiFile).then(
      nuovo => {
        if (nuovo) { errori.delete(id); aggiorna(true); }
        else if (interaPronta(s.sorgente)) errori.delete(id);
        else { errori.add(id); disegna(); }
      },
      () => { errori.add(id); disegna(); }, // file malformato: promessa rifiutata
    );
  }

  function aggiorna(forza = false) {
    if (!aperto) return;
    // i layer esterni nascono e spariscono: il registro e le schede si allineano a ogni lettura
    const { uscite } = sincronizzaEsterne(leggiEsterni(map));
    for (const id of uscite) stato.delete(id);
    for (const s of SORGENTI) if (!stato.has(s.id)) stato.set(s.id, schedaVuota(s));
    if (!stato.has(corrente)) corrente = SORGENTI[0].id;
    for (const s of stato.values()) {
      if (!attiva(map, s.sorgente)) { s.righe = []; s.troppe = false; continue; }
      caricaInteraSeServe(s);
      let righe = leggiVista(map, s.sorgente);
      if (criterio.length) righe = righeIn(righe, criterio);
      const taglio = taglia(righe, s.sorgente, LIMITE_RIGHE);
      s.troppe = taglio.troppe;
      s.righe = taglio.righe;
      const prima = !s.colonne.length;
      s.colonne = colonneIntere(s.sorgente) ?? unisciColonne(s.colonne, s.righe);
      if (prima) s.colonne = applicaPreferenze(s.colonne, lette(s.sorgente.id) ?? preferenzeIniziali(s.colonne, s.sorgente.colonne));
    }
    // la scheda corrente resta se ha righe (o se è una sorgente a richiesta ancora da caricare); altrimenti la prima con righe o la prima accesa
    const correnteStato = stato.get(corrente);
    const attesaRichiesta = correnteStato.sorgente.aRichiesta && !interaPronta(correnteStato.sorgente);
    if (!correnteStato.righe.length && !attesaRichiesta) {
      const tutte = [...stato.values()];
      const prima = tutte.find(s => s.righe.length) ?? tutte.find(accesa);
      if (prima) corrente = prima.sorgente.id;
    }
    if (!forza && firmaVista(stato.values(), corrente, accesa) === ultimaFirma) return;
    disegna();
  }
  const rinviaAggiorna = () => { clearTimeout(rinvio); rinvio = setTimeout(aggiorna, RITARDO); };

  // --- strumenti di selezione ---
  const strumenti = collegaStrumenti(map, {
    suCriterio: (poligoni, { aggiungi }) => {
      messaggio = '';
      criterio = aggiungi ? [...criterio, ...poligoni] : poligoni;
      aggiorna(true);
    },
    suMessaggio: testo => { messaggio = testo; nota.textContent = testo; },
    // Sulla scheda «Edifici e collegamenti» il clic prende l'impronta dell'edificio invece del riquadro attorno al
    // puntatore; sulle altre schede l'elenco vuoto lascia il comportamento di prima.
    areaSottoClic: punto => (corrente === 'edifici' ? areaEdificio(map, punto) : []),
  });

  // --- disegno ---
  // Ricorda dov'era il focus dentro `contenitore` e ritorna la funzione che lo rimette dopo il ridisegno.
  // Se il focus era altrove (mappa, ricerca) non fa nulla; se l'elemento sparisce, il focus va al cassetto.
  function ricordaFocus(contenitore) {
    const att = document.activeElement;
    if (!att || !contenitore.contains(att)) return () => {};
    const id = att.closest('[data-focus]')?.dataset.focus ?? null;
    const sel = typeof att.selectionStart === 'number' ? [att.selectionStart, att.selectionEnd] : null;
    return () => {
      const nuovo = id == null ? null : [...contenitore.querySelectorAll('[data-focus]')].find(x => x.dataset.focus === id);
      nuovo?.focus();
      if (nuovo && sel) { try { nuovo.setSelectionRange(sel[0], sel[1]); } catch { /* campo senza selezione */ } }
      if (!cassetto.contains(document.activeElement)) cassetto.focus();
    };
  }
  const dopoSelezione = s => { disegnaGriglia(s); disegnaEsporta(s); evidenziaSelezione(s); };

  // --- condizioni e riepilogo ---
  const numeroCond = v => { const s = cella(v).replace(',', '.').trim(); if (s === '') return null; const n = Number(s); return Number.isFinite(n) ? n : null; };
  // Una condizione «attiva» è quella che `applicaCondizioni` userà davvero (le incomplete vengono ignorate lì).
  const condizioneAttiva = ({ campo, op, valore } = {}) => {
    if (op === 'vuoto' || op === 'nonVuoto') return typeof campo === 'string' && campo !== '';
    if (typeof campo !== 'string' || campo === '' || !OPERATORI.includes(op)) return false;
    const v = cella(valore).trim();
    if (v === '') return false;
    if (op === 'maggiore' || op === 'minore') return numeroCond(v) != null;
    return true;
  };
  const inRiepilogo = s => s.riepilogo != null;
  // Le colonne dei gruppi: la colonna del raggruppamento, il conteggio e, con un calcolo, quante righe hanno valore e il risultato.
  function colonneGruppi(r) {
    const campi = [r.per, 'righe'];
    if (r.calcola) campi.push('con_valore', `${r.calcola.funzione}_${r.calcola.campo}`);
    return campi.map(campo => ({ campo, visibile: true, esporta: true }));
  }
  const colonneMostrate = s => (inRiepilogo(s) ? colonneGruppi(s.riepilogo) : s.colonne.filter(c => c.visibile));
  const colonneEsportate = s => (inRiepilogo(s) ? colonneGruppi(s.riepilogo) : colonneDaEsportare(s.colonne));
  // Etichetta di una colonna: per il risultato di un calcolo (es. media_altezza) si compone la funzione tradotta e il nome tradotto del campo.
  function etichettaColonna(campo, r) {
    if (r?.calcola) {
      const risultato = `${r.calcola.funzione}_${r.calcola.campo}`;
      if (campo === risultato) return `${t(`tabella.riepilogo.funzione.${r.calcola.funzione}`)} ${tl(r.calcola.campo)}`;
    }
    return tl(campo);
  }
  // Righe filtrate: testo, condizioni e criterio, prima dell'ordinamento e del riepilogo. In cache finché non cambiano
  // righe (che includono il criterio sulla mappa), testo o condizioni: lo stesso array finché questi tre non cambiano.
  function filtrate(s) {
    const firma = `${s.filtro}|${JSON.stringify(s.condizioni)}`;
    if (s._filtrate && s._righe === s.righe && s._filtroFirma === firma) return s._filtrate;
    const out = filtra(applicaCondizioni(s.righe, s.condizioni), s.filtro);
    s._filtrate = out;
    s._righe = s.righe;
    s._filtroFirma = firma;
    return out;
  }
  // Righe mostrate: da filtrate, poi (in riepilogo) i gruppi e le condizioni sui gruppi, poi l'ordinamento.
  // In cache finché non cambiano le righe filtrate, l'ordinamento o il riepilogo.
  function righeOrdinate(s) {
    const base = filtrate(s);
    const firma = `${s.ordine?.campo ?? ''}|${s.ordine?.verso ?? ''}|${JSON.stringify(s.riepilogo)}`;
    if (s._ordinate && s._ordinataDa === base && s._firma === firma) return s._ordinate;
    let out;
    if (inRiepilogo(s)) {
      const gruppi = riepiloga(base, s.riepilogo);
      s._totaleGruppi = gruppi.length;
      out = applicaCondizioni(gruppi, s.riepilogo.condizioni);
    } else {
      s._totaleGruppi = null;
      out = base;
    }
    out = s.ordine ? ordina(out, s.ordine.campo, s.ordine.verso) : out;
    s._ordinate = out;
    s._ordinataDa = base;
    s._firma = firma;
    return out;
  }
  const formattaNumero = v => (Number.isInteger(v) ? String(v) : String(Number(v.toFixed(2))));

  // Accende gli edifici 3D se spenti: spunta la casella e invia change, come in core/strumenti.js.
  function accendi3dSeSpento() {
    const casella = document.getElementById('strato-edifici3d');
    if (casella && !casella.checked) { casella.checked = true; casella.dispatchEvent(new Event('change')); }
  }

  function assicuraLegendaColore() {
    if (legendaColore) return;
    legendaColore = el('div', 'legenda legenda-interrogazione lg-interrogazione');
    legendaColore.hidden = true;
    legendaColore.append(el('strong', null, t('tabella.colora.titolo')));
    const avvisoZoom = el('p', 'interrogazione-avviso', t('tabella.colora.avvisoZoom'));
    const avviso3d = el('p', 'interrogazione-avviso', t('tabella.colora.avviso3d'));
    legendaCorpo = el('div', 'interrogazione-corpo');
    legendaColore.append(avvisoZoom, avviso3d, legendaCorpo);
    document.getElementById('legende')?.append(legendaColore);
    const aggiornaAvvisi = () => {
      avvisoZoom.hidden = map.getZoom() >= 12;
      avviso3d.hidden = volumi3dAcceso(map);
    };
    map.on('zoomend', aggiornaAvvisi);
    document.addEventListener('vista3d', aggiornaAvvisi);
    aggiornaAvvisi();
  }

  function aggiornaLegendaColore(risultati) {
    assicuraLegendaColore();
    if (!risultati) { legendaColore.hidden = true; return; }
    legendaColore.hidden = false;
    legendaCorpo.replaceChildren();
    const n = risultati.perFid.size;
    legendaCorpo.append(el('p', 'interrogazione-n', tn('tabella.colora.edifici', n)));
    if (!n) {
      legendaCorpo.append(el('p', 'interrogazione-nessuno', t('tabella.colora.nessuno')));
    } else {
      for (const c of risultati.legenda) {
        const riga = el('div', 'interrogazione-classe');
        const i = el('i', null, '');
        i.style.background = c.colore;
        const intervallo = c.da == null ? '' : (c.da === c.a ? formattaNumero(c.da) : `${formattaNumero(c.da)} – ${formattaNumero(c.a)}`);
        riga.append(i, el('span', 'interrogazione-intervallo', intervallo), el('span', 'interrogazione-conto', String(c.n)));
        legendaCorpo.append(riga);
      }
      if (risultati.senzaValore) {
        const riga = el('div', 'interrogazione-classe');
        const i = el('i', null, '');
        i.style.background = COLORE_SENZA_VALORE;
        riga.append(i, el('span', 'interrogazione-intervallo', t('tabella.colora.senzaValore')), el('span', 'interrogazione-conto', String(risultati.senzaValore)));
        legendaCorpo.append(riga);
      }
      legendaCorpo.append(pulsante('interrogazione-togli', t('tabella.colora.togli'), t('tabella.colora.togli'), spegniColore));
    }
    legendaCorpo.append(el('p', 'interrogazione-nota', t('tabella.colora.sospesi')));
  }

  // Spegnimento manuale (anche da «Togli colori» e «torna alla vista»): immediato, annulla la chiamata in attesa.
  function spegniColore() {
    coloraAttivo = false;
    const cb = document.querySelector('.tabella-colora-casella');
    if (cb) cb.checked = false;
    sincronizzaColore();
  }

  // Una sola funzione: spegne subito (annullando la chiamata in attesa) o rinvia di RITARDO_COLORE la ricoloritura.
  function sincronizzaColore() {
    clearTimeout(rinvioColore);
    const s = stato.get(corrente);
    const attivo = aperto && coloraAttivo && corrente === 'edifici' && accesa(s);
    if (!attivo) {
      coloraAttivo = false; // chiusura tabella, cambio scheda o sorgente non più attiva spengono l'interruttore
      const cb = document.querySelector('.tabella-colora-casella');
      if (cb) cb.checked = false;
      ultimaFirmaColore = null;
      interrogazioneEdifici3d(map, null);
      if (legendaColore) legendaColore.hidden = true;
      return;
    }
    rinvioColore = setTimeout(() => {
      rinvioColore = null;
      const attuale = stato.get(corrente);
      if (!aperto || corrente !== 'edifici' || !accesa(attuale)) return;
      const righe = filtrate(attuale);
      if (ultimaFirmaColore && ultimaFirmaColore.campo === campoColore && ultimaFirmaColore.righe === righe) return; // l'ordinamento non ricolora
      ultimaFirmaColore = { campo: campoColore, righe };
      const risultati = coloriRisultati(righe, campoColore);
      interrogazioneEdifici3d(map, risultati.perFid);
      aggiornaLegendaColore(risultati);
    }, RITARDO_COLORE);
  }

  // Comandi «Colora in mappa» + «Colore: unico / per colonna», solo nella scheda edifici.
  function disegnaColora() {
    const gruppo = el('div', 'tabella-colora');
    const label = el('label', null);
    const casella = el('input', 'tabella-colora-casella');
    casella.type = 'checkbox';
    casella.checked = coloraAttivo;
    casella.setAttribute('aria-label', t('tabella.colora'));
    label.append(casella, t('tabella.colora'));
    const selezione = el('select', 'tabella-colora-scala');
    selezione.setAttribute('aria-label', t('tabella.colora.colore'));
    selezione.dataset.focus = 'colora';
    selezione.append(new Option(t('tabella.colora.unico'), ''));
    for (const c of COLONNE_SCALA) selezione.append(new Option(t('tabella.colora.perColonna', { colonna: tl(c) }), c));
    selezione.value = campoColore ?? '';
    selezione.addEventListener('change', () => { campoColore = selezione.value || null; sincronizzaColore(); });
    casella.addEventListener('change', () => {
      coloraAttivo = casella.checked;
      if (coloraAttivo) accendi3dSeSpento();
      sincronizzaColore();
    });
    gruppo.append(label, selezione);
    return gruppo;
  }

  // La sorgente edifici non è più attiva quando 2D e 3D sono entrambi spenti: spegne l'interrogazione.
  document.addEventListener('change', e => {
    if (e.target?.id === 'strato-edificato' || e.target?.id === 'strato-edifici3d') sincronizzaColore();
  });

  function conto(s) {
    const righe = righeOrdinate(s);
    return inRiepilogo(s) ? { n: righe.length, m: s._totaleGruppi, gruppi: true } : { n: righe.length, m: s.righe.length, gruppi: false };
  }
  function aggiornaConteggio(s) {
    if (!elementoConteggio) return;
    const c = conto(s);
    elementoConteggio.textContent = c.gruppi ? t('tabella.conteggio.gruppi', { n: c.n, m: c.m }) : t('tabella.conteggio.righe', { n: c.n, m: c.m });
  }
  function aggiornaBadge(s) {
    if (!badgeCondizioni) return;
    const attive = (inRiepilogo(s) ? s.riepilogo.condizioni : s.condizioni).filter(condizioneAttiva).length;
    badgeCondizioni.textContent = attive ? String(attive) : '';
    badgeCondizioni.hidden = !attive;
  }
  // Un clic su un gruppo riporta alle righe che gli corrispondono, con la condizione adatta (voce per gli elenchi separati, vuoto per il gruppo vuoto).
  function tornaAlleRighe(s, gruppo) {
    const per = s.riepilogo.per;
    const valore = cella(gruppo.proprieta[per]);
    const cond = valore === '' ? { campo: per, op: 'vuoto' } : (s.riepilogo.separa ? { campo: per, op: 'voce', valore } : { campo: per, op: 'uguale', valore });
    s.riepilogo = null;
    s.condizioni = [...s.condizioni, cond];
    s.ordine = null;
    s.sel = nuovoStato();
    disegna();
  }
  // Aggiorna solo ciò che dipende dalle righe (griglia, export e conteggi) senza ricostruire i menu: il focus resta nel campo del valore.
  function aggiornaDati(s) {
    disegnaGriglia(s);
    disegnaEsporta(s);
    aggiornaConteggio(s);
    aggiornaBadge(s);
  }

  function disegnaSchede() {
    const ripristina = ricordaFocus(schede);
    schede.replaceChildren();
    for (const s of stato.values()) {
      const n = s.righe.length;
      // un layer spento non ha scheda; una sorgente a richiesta non ancora caricata compare senza conteggio
      if (!accesa(s) || (!n && s.sorgente.id !== corrente && !s.sorgente.aRichiesta)) continue;
      const b = el('button', 'tabella-scheda', !n && s.sorgente.aRichiesta ? s.sorgente.nome : `${s.sorgente.nome} · ${n}`);
      b.type = 'button';
      b.dataset.focus = `scheda:${s.sorgente.id}`;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(s.sorgente.id === corrente));
      b.addEventListener('click', () => { corrente = s.sorgente.id; caricaInteraSeServe(s); disegna(); });
      schede.append(b);
    }
    ripristina();
  }

  function disegnaColonne(s) {
    const dettagli = el('details', 'tabella-colonne');
    dettagli.open = dettagliAperti;
    // il menu è fixed (la barra scorre in orizzontale e lo taglierebbe): lo si ancora sopra il pulsante
    const posiziona = () => {
      if (!dettagli.open) return;
      const r = dettagli.querySelector('summary').getBoundingClientRect();
      const menu = dettagli.querySelector('.tabella-colonne-elenco');
      menu.style.left = `${Math.max(4, Math.min(r.left, window.innerWidth - menu.offsetWidth - 4))}px`;
      menu.style.bottom = `${window.innerHeight - r.top + 4}px`;
    };
    dettagli.addEventListener('toggle', () => { dettagliAperti = dettagli.open; posiziona(); });
    requestAnimationFrame(posiziona);
    const sommario = el('summary', null);
    sommario.innerHTML = svgTabella('colonne');
    sommario.setAttribute('aria-label', t('tabella.colonne'));
    sommario.title = t('tabella.colonne');
    sommario.dataset.focus = 'colonne';
    dettagli.append(sommario);
    const elenco = el('ul', 'tabella-colonne-elenco');
    s.colonne.forEach(c => {
      const nome = tl(c.campo);
      const voce = el('li');
      const vis = el('input');
      vis.type = 'checkbox';
      vis.dataset.focus = `col-vis:${c.campo}`;
      vis.checked = c.visibile;
      vis.setAttribute('aria-label', t('tabella.colonna.visibile', { nome }));
      vis.addEventListener('change', () => { s.colonne = commutaColonna(s.colonne, c.campo, 'visibile'); salvaColonne(s); disegna(); });
      const esp = el('input');
      esp.type = 'checkbox';
      esp.dataset.focus = `col-esp:${c.campo}`;
      esp.checked = c.esporta;
      esp.setAttribute('aria-label', t('tabella.colonna.esporta', { nome }));
      esp.addEventListener('change', () => { s.colonne = commutaColonna(s.colonne, c.campo, 'esporta'); salvaColonne(s); disegnaEsporta(s); });
      const su = pulsante('tabella-sposta', '◀', t('tabella.colonna.su', { nome }), () => { s.colonne = spostaColonna(s.colonne, c.campo, -1); salvaColonne(s); disegna(); });
      const giu = pulsante('tabella-sposta', '▶', t('tabella.colonna.giu', { nome }), () => { s.colonne = spostaColonna(s.colonne, c.campo, 1); salvaColonne(s); disegna(); });
      su.dataset.focus = `col-su:${c.campo}`;
      giu.dataset.focus = `col-giu:${c.campo}`;
      voce.append(vis, el('span', 'tabella-colonna-nome', nome), esp, su, giu);
      elenco.append(voce);
    });
    dettagli.append(elenco);
    const azioni = el('div', 'tabella-azioni-righe');
    const ordine = () => righeOrdinate(s).map(r => r.chiave);
    for (const [id, testo, f] of [['tutte', t('tabella.riga.tutte'), tutte], ['svuota', t('tabella.svuota'), nessuna], ['inverti', t('tabella.inverti'), inverti]]) {
      const b = pulsanteIcona('tabella-azione', id, testo, () => { s.sel = f(s.sel, ordine()); dopoSelezione(s); });
      b.dataset.focus = `azione:${id}`;
      azioni.append(b);
    }
    return [dettagli, azioni];
  }

  // Menu «Condizioni»: righe colonna · operatore · valore, una per condizione. In riepilogo agisce sulle colonne dei gruppi.
  function disegnaCondizioni(s) {
    const dettagli = el('details', 'tabella-condizioni');
    dettagli.open = condizioniAperte;
    dettagli.classList.toggle('attivo', (inRiepilogo(s) ? s.riepilogo.condizioni : s.condizioni).some(condizioneAttiva));
    const posiziona = () => {
      if (!dettagli.open) return;
      const r = dettagli.querySelector('summary').getBoundingClientRect();
      const menu = dettagli.querySelector('.tabella-condizioni-elenco');
      menu.style.left = `${Math.max(4, Math.min(r.left, window.innerWidth - menu.offsetWidth - 4))}px`;
      menu.style.bottom = `${window.innerHeight - r.top + 4}px`;
    };
    dettagli.addEventListener('toggle', () => { condizioniAperte = dettagli.open; posiziona(); });
    requestAnimationFrame(posiziona);
    const sommario = el('summary', null);
    sommario.innerHTML = svgTabella('condizioni');
    sommario.setAttribute('aria-label', t('tabella.condizioni'));
    sommario.title = t('tabella.condizioni');
    sommario.dataset.focus = 'condizioni';
    badgeCondizioni = el('span', 'tabella-menu-n', '');
    sommario.append(badgeCondizioni);
    dettagli.append(sommario);

    const colonne = inRiepilogo(s) ? colonneGruppi(s.riepilogo) : s.colonne;
    const condizioni = inRiepilogo(s) ? s.riepilogo.condizioni : s.condizioni;
    const elenco = el('div', 'tabella-condizioni-elenco');
    const opzioniCampo = campoScelto => colonne.map(c => {
      const o = el('option', null, etichettaColonna(c.campo, inRiepilogo(s) ? s.riepilogo : null));
      o.value = c.campo;
      o.selected = c.campo === campoScelto;
      return o;
    });
    const opzioniOperatore = scelto => OPERATORI.map(op => {
      const o = el('option', null, t(`tabella.condizione.op.${op}`));
      o.value = op;
      o.selected = op === scelto;
      return o;
    });

    const applica = (cond, campo, op, valore) => {
      cond.campo = campo;
      cond.op = op;
      cond.valore = valore;
      // i campi vuoto/nonVuoto non hanno valore: lo si nasconde subito (o lo si mostra tornando a un operatore con valore)
      disegna();
    };

    condizioni.forEach((cond, i) => {
      const voce = el('div', 'tabella-condizione');
      const selCampo = el('select', 'tabella-condizione-campo');
      selCampo.setAttribute('aria-label', t('tabella.condizione.colonna'));
      selCampo.dataset.focus = `cond-campo:${i}`;
      selCampo.append(...opzioniCampo(cond.campo));
      const selOp = el('select', 'tabella-condizione-op');
      selOp.setAttribute('aria-label', t('tabella.condizione.operatore'));
      selOp.dataset.focus = `cond-op:${i}`;
      selOp.append(...opzioniOperatore(cond.op));
      const inputValore = el('input', 'tabella-condizione-valore');
      inputValore.type = 'text';
      inputValore.value = cond.valore ?? '';
      inputValore.setAttribute('aria-label', t('tabella.condizione.valore'));
      inputValore.dataset.focus = `cond-valore:${i}`;
      inputValore.hidden = cond.op === 'vuoto' || cond.op === 'nonVuoto';
      const togli = pulsante('tabella-condizione-togli', '×', t('tabella.condizione.togli'), () => { condizioni.splice(i, 1); disegna(); });
      togli.dataset.focus = `cond-togli:${i}`;
      selCampo.addEventListener('change', () => applica(cond, selCampo.value, selOp.value, inputValore.value));
      selOp.addEventListener('change', () => { cond.op = selOp.value; inputValore.hidden = selOp.value === 'vuoto' || selOp.value === 'nonVuoto'; disegna(); });
      let rinvioValore = null;
      inputValore.addEventListener('input', () => {
        clearTimeout(rinvioValore);
        rinvioValore = setTimeout(() => { cond.valore = inputValore.value; aggiornaDati(s); }, 200);
      });
      voce.append(selCampo, selOp, inputValore, togli);
      elenco.append(voce);
    });
    const aggiungi = pulsante('tabella-condizioni-aggiungi', t('tabella.condizione.aggiungi'), t('tabella.condizione.aggiungi'), () => {
      condizioni.push({ campo: colonne[0]?.campo ?? '', op: 'uguale', valore: '' });
      condizioniAperte = true;
      disegna();
    });
    aggiungi.dataset.focus = 'cond-aggiungi';
    elenco.append(aggiungi);
    dettagli.append(elenco);
    aggiornaBadge(s);
    return dettagli;
  }

  // Menu «Riepiloga»: raggruppa per una colonna, conta ogni voce degli elenchi, calcolo facoltativo sui gruppi.
  function disegnaRiepilogo(s) {
    const dettagli = el('details', 'tabella-riepilogo');
    dettagli.open = riepilogoAperto;
    dettagli.classList.toggle('attivo', inRiepilogo(s));
    const posiziona = () => {
      if (!dettagli.open) return;
      const r = dettagli.querySelector('summary').getBoundingClientRect();
      const menu = dettagli.querySelector('.tabella-riepilogo-elenco');
      menu.style.left = `${Math.max(4, Math.min(r.left, window.innerWidth - menu.offsetWidth - 4))}px`;
      menu.style.bottom = `${window.innerHeight - r.top + 4}px`;
    };
    dettagli.addEventListener('toggle', () => { riepilogoAperto = dettagli.open; posiziona(); });
    requestAnimationFrame(posiziona);
    const sommario = el('summary', null);
    sommario.innerHTML = svgTabella('riepilogo');
    sommario.setAttribute('aria-label', t('tabella.riepilogo'));
    sommario.title = t('tabella.riepilogo');
    sommario.dataset.focus = 'riepilogo';
    dettagli.append(sommario);

    const r = s.riepilogo;
    const elenco = el('div', 'tabella-riepilogo-elenco');
    const opzioni = campoScelto => s.colonne.map(c => {
      const o = el('option', null, etichettaColonna(c.campo, null));
      o.value = c.campo;
      o.selected = c.campo === campoScelto;
      return o;
    });

    const rigaPer = el('div', 'tabella-riepilogo-riga');
    rigaPer.append(el('label', null, t('tabella.riepilogo.raggruppa')));
    const selPer = el('select', 'tabella-riepilogo-per');
    selPer.setAttribute('aria-label', t('tabella.riepilogo.raggruppa'));
    selPer.dataset.focus = 'riepilogo-per';
    selPer.append(new Option(t('tabella.riepilogo.nessuno'), ''));
    selPer.append(...opzioni(r?.per));
    selPer.value = r?.per ?? '';
    selPer.addEventListener('change', () => {
      if (!selPer.value) { s.riepilogo = null; s.ordine = null; s.sel = nuovoStato(); disegna(); return; }
      s.riepilogo = { per: selPer.value, separa: CAMPI_ELENCO.has(selPer.value), calcola: null, condizioni: [] };
      s.ordine = null;
      s.sel = nuovoStato();
      riepilogoAperto = true;
      disegna();
    });
    rigaPer.append(selPer);
    elenco.append(rigaPer);

    const rigaVoci = el('div', 'tabella-riepilogo-riga');
    const cbVoci = el('input');
    cbVoci.type = 'checkbox';
    cbVoci.dataset.focus = 'riepilogo-voci';
    cbVoci.checked = r?.separa ?? false;
    cbVoci.disabled = !r;
    cbVoci.addEventListener('change', () => { if (s.riepilogo) { s.riepilogo.separa = cbVoci.checked; disegna(); } });
    const labVoci = el('label', null, t('tabella.riepilogo.contaVoci'));
    labVoci.prepend(cbVoci);
    rigaVoci.append(labVoci);
    elenco.append(rigaVoci);

    const rigaCalcolo = el('div', 'tabella-riepilogo-riga');
    rigaCalcolo.append(el('label', null, t('tabella.riepilogo.calcolo')));
    const selFn = el('select', 'tabella-riepilogo-fn');
    selFn.setAttribute('aria-label', t('tabella.riepilogo.calcolo'));
    selFn.dataset.focus = 'riepilogo-fn';
    selFn.append(new Option(t('tabella.riepilogo.funzione.nessuna'), ''));
    for (const fn of FUNZIONI_CALCOLO) selFn.append(new Option(t(`tabella.riepilogo.funzione.${fn}`), fn));
    selFn.value = r?.calcola?.funzione ?? '';
    selFn.disabled = !r;
    const selCampo = el('select', 'tabella-riepilogo-campo');
    selCampo.setAttribute('aria-label', t('tabella.riepilogo.campo'));
    selCampo.dataset.focus = 'riepilogo-campo';
    selCampo.append(...opzioni(r?.calcola?.campo));
    selCampo.value = r?.calcola?.campo ?? '';
    selCampo.disabled = !r || !selFn.value;
    const applicaCalcolo = () => {
      if (!s.riepilogo) return;
      if (!selFn.value) { s.riepilogo.calcola = null; disegna(); return; }
      s.riepilogo.calcola = { funzione: selFn.value, campo: selCampo.value || s.colonne[0]?.campo };
      riepilogoAperto = true;
      disegna();
    };
    selFn.addEventListener('change', applicaCalcolo);
    selCampo.addEventListener('change', applicaCalcolo);
    rigaCalcolo.append(selFn, selCampo);
    elenco.append(rigaCalcolo);
    dettagli.append(elenco);
    return dettagli;
  }

  function disegnaEsporta(s, crea = false) {
    const righe = righeDaEsportare(righeOrdinate(s), s.sel);
    const colonne = colonneEsportate(s);
    // i gruppi del riepilogo non hanno geometria: si esporta solo il CSV
    const formati = inRiepilogo(s) ? [['csv', t('tabella.csv')]] : [['csv', t('tabella.csv')], ['geojson', t('tabella.geojson')]];
    const pulsanti = crea ? formati.map(([f]) => {
      const b = el('button', 'tabella-esporta');
      b.type = 'button';
      b.innerHTML = `${svgTabella('esporta')}<span class="tabella-esporta-nome"></span><span class="tabella-esporta-n"></span>`;
      b.addEventListener('click', () => esportaFile(s, f));
      b.dataset.focus = `esporta:${f}`;
      esportazioni.set(f, b);
      return b;
    }) : [];
    for (const [f, nome] of formati) {
      const b = esportazioni.get(f);
      if (!b) continue;
      const completo = t('tabella.esporta', { formato: nome, righe: righe.length, colonne: colonne.length });
      b.querySelector('.tabella-esporta-nome').textContent = nome;
      b.querySelector('.tabella-esporta-n').textContent = `${righe.length} × ${colonne.length}`;
      b.setAttribute('aria-label', completo);
      // senza righe o senza colonne scelte non c'è nulla da esportare
      b.disabled = !righe.length || !colonne.length || !s.sorgente.esporta;
      b.title = s.sorgente.esporta ? completo : t('tabella.nessunaEsportazione');
    }
    return pulsanti;
  }

  function esportaFile(s, formato) {
    const righe = righeDaEsportare(righeOrdinate(s), s.sel);
    const colonne = colonneEsportate(s);
    if (!righe.length || !colonne.length || !s.sorgente.esporta) return;
    const id = s.sorgente.id;
    let testo;
    let mime;
    if (formato === 'csv') {
      testo = csv(righe, colonne, { fonte: s.sorgente.fonte });
      mime = 'text/csv;charset=utf-8';
    } else {
      if (inRiepilogo(s)) return; // i gruppi non hanno geometria: niente GeoJSON
      if (s.sorgente.approssimata && !window.confirm(t('tabella.conferma.geojson'))) return;
      testo = geojson(righe, colonne, { layer: id, fonte: s.sorgente.fonte, approssimata: s.sorgente.approssimata, puntoInterno: s.sorgente.puntoInterno, data: new Date().toISOString().slice(0, 10) });
      mime = 'application/geo+json;charset=utf-8';
    }
    scaricaFile(new Blob([testo], { type: mime }), nomeFile(id, formato === 'csv' ? 'csv' : 'geojson'));
  }

  function disegnaBarra(s) {
    const ripristina = ricordaFocus(barra);
    barra.replaceChildren();
    esportazioni.clear();
    const gruppo = el('div', 'tabella-strumenti');
    gruppo.setAttribute('role', 'group');
    gruppo.setAttribute('aria-label', t('tabella.strumenti'));
    for (const modo of ['click', 'riquadro', 'poligono', 'area']) {
      const b = pulsanteIcona('tabella-strumento', modo, t(`tabella.strumento.${modo}`), () => {
        strumenti.imposta(strumenti.modo() === modo ? null : modo);
        disegnaBarra(s);
      });
      b.dataset.modo = modo; // il CSS su telefono nasconde riquadro e poligono
      b.dataset.focus = `strumento:${modo}`;
      b.setAttribute('aria-pressed', String(strumenti.modo() === modo));
      gruppo.append(b);
    }
    const livello = el('select', 'tabella-livello');
    livello.dataset.focus = 'livello';
    livello.setAttribute('aria-label', t('tabella.livello'));
    for (const l of ['circoscrizione', 'quartiere', 'upl']) livello.append(new Option(t(`tabella.livello.${l}`), l));
    livello.value = livelloArea;
    livello.addEventListener('change', () => { livelloArea = livello.value; strumenti.livello(livelloArea); });
    gruppo.append(livello);
    const torna = criterio.length ? pulsanteIcona('tabella-azione', 'torna', t('tabella.tornaVista'), () => {
      criterio = [];
      messaggio = '';
      spegniColore(); // tornare alla vista intera spegne l'interrogazione
      aggiorna(true);
    }) : null;
    const filtro = el('input', 'tabella-filtro');
    filtro.type = 'search';
    filtro.dataset.focus = 'filtro';
    filtro.placeholder = t('tabella.filtro');
    filtro.setAttribute('aria-label', t('tabella.filtro'));
    filtro.value = s.filtro;
    filtro.addEventListener('input', () => {
      clearTimeout(rinvioFiltro);
      rinvioFiltro = setTimeout(() => {
        s.filtro = filtro.value;
        if (s.sorgente.id === corrente) { disegnaGriglia(s); disegnaEsporta(s); }
      }, 200);
    });
    if (torna) torna.dataset.focus = 'torna';
    elementoConteggio = el('span', 'tabella-conteggio', '');
    elementoConteggio.dataset.focus = 'conteggio';
    barra.append(gruppo, ...(torna ? [torna] : []), filtro, elementoConteggio, ...(s.sorgente.id === 'edifici' ? [disegnaColora()] : []), disegnaCondizioni(s), disegnaRiepilogo(s));
    aggiornaConteggio(s);
    const esporti = el('div', 'tabella-esporti');
    esporti.append(...disegnaEsporta(s, true));
    barra.append(...disegnaColonne(s), esporti);
    ripristina();
  }

  function disegnaGriglia(s) {
    const ripristina = ricordaFocus(corpo);
    costruisciGriglia(s);
    ripristina();
    sincronizzaColore();
  }

  function costruisciGriglia(s) {
    corpo.replaceChildren();
    const righe = righeOrdinate(s);
    if (!accesa(s)) { nota.textContent = messaggio; corpo.append(el('p', 'tabella-vuota', t('tabella.nessunLayer'))); return; }
    if (haIntera(s.sorgente)) {
      const id = s.sorgente.id;
      if (!interaPronta(s.sorgente) && !errori.has(id)) {
        nota.textContent = messaggio;
        corpo.append(el('p', 'tabella-vuota', t('tabella.caricamento')));
        return;
      }
      if (errori.has(id)) {
        nota.textContent = '';
        corpo.append(el('p', 'tabella-vuota', t('tabella.erroreCaricamento')),
          pulsante('tabella-riprova', t('tabella.riprova'), t('tabella.riprova'), () => { errori.delete(id); caricaInteraSeServe(s); disegna(); }));
        return;
      }
    }
    if (!s.righe.length) { nota.textContent = messaggio; corpo.append(el('p', 'tabella-vuota', t('tabella.vuota'))); return; }
    const avvisi = [messaggio, criterio.length || haIntera(s.sorgente) ? '' : t('tabella.soloVista'), s.sorgente.approssimata ? t('tabella.approssimata') : '',
      s.sorgente.puntoInterno ? t('tabella.puntoInternoAvviso') : '',
      s.sorgente.id === 'edifici' ? t('tabella.edifici.avviso') : '',
      inRiepilogo(s) && s.riepilogo.separa ? t('tabella.riepilogo.avvisoVoci') : '',
      s.troppe ? t('tabella.troppe', { max: LIMITE_RIGHE }) : '', righe.length > MAX_DOM ? t('tabella.mostrate', { n: MAX_DOM }) : ''];
    nota.textContent = avvisi.filter(Boolean).join(' ');

    const visibili = colonneMostrate(s);
    const chiavi = righe.map(r => r.chiave);
    const tabella = el('table', 'tabella-griglia');
    tabella.setAttribute('role', 'grid');
    tabella.setAttribute('aria-rowcount', String(righe.length + 1));
    tabella.setAttribute('aria-colcount', String(visibili.length + 1));

    const testa = tabella.createTHead().insertRow();
    const tutteCasella = el('input');
    tutteCasella.type = 'checkbox';
    tutteCasella.dataset.focus = 'tutte-righe';
    tutteCasella.setAttribute('aria-label', t('tabella.riga.tutte'));
    const st = statoTutte(s.sel, chiavi);
    tutteCasella.checked = st === 'tutte';
    tutteCasella.indeterminate = st === 'parziale';
    tutteCasella.addEventListener('change', () => {
      s.sel = tutteCasella.checked ? tutte(s.sel, chiavi) : nessuna(s.sel, chiavi);
      dopoSelezione(s);
    });
    testa.insertCell().append(tutteCasella);
    testa.cells[0].className = 'tabella-casella';
    for (const c of visibili) {
      const th = document.createElement('th');
      th.scope = 'col';
      const ordinata = s.ordine?.campo === c.campo;
      th.setAttribute('aria-sort', ordinata ? (s.ordine.verso === 'su' ? 'ascending' : 'descending') : 'none');
      const nome = etichettaColonna(c.campo, inRiepilogo(s) ? s.riepilogo : null);
      const ord = pulsante('tabella-ordina', nome, t('tabella.ordina', { nome }), () => {
        s.ordine = { campo: c.campo, verso: ordinata && s.ordine.verso === 'su' ? 'giu' : 'su' };
        disegnaGriglia(s);
      });
      ord.dataset.focus = `ord:${c.campo}`;
      th.append(ord);
      testa.append(th);
    }

    const corpoTabella = tabella.createTBody();
    const mostrate = righe.slice(0, MAX_DOM);
    if (!mostrate.some(r => r.chiave === rigaAttiva)) rigaAttiva = mostrate[0]?.chiave ?? null;
    mostrate.forEach((r, i) => {
      const tr = corpoTabella.insertRow();
      tr.tabIndex = r.chiave === rigaAttiva ? 0 : -1;
      tr.dataset.chiave = r.chiave;
      tr.dataset.focus = `riga:${r.chiave}`;
      tr.setAttribute('aria-rowindex', String(i + 2));
      tr.setAttribute('aria-selected', String(s.sel.sel.has(r.chiave)));
      const casella = el('input');
      casella.type = 'checkbox';
      casella.checked = s.sel.sel.has(r.chiave);
      casella.dataset.focus = `casella:${r.chiave}`;
      casella.tabIndex = -1; // si naviga per righe, non per caselle
      casella.setAttribute('aria-label', t('tabella.riga.seleziona'));
      casella.addEventListener('click', e => {
        s.sel = commutaRiga(s.sel, r.chiave, chiavi, e.shiftKey);
        dopoSelezione(s);
      });
      const primo = tr.insertCell();
      primo.className = 'tabella-casella';
      primo.append(casella);
      for (const c of visibili) {
        const td = tr.insertCell(), testo = cella(r.proprieta[c.campo]), url = testo && s.sorgente.collegamenti?.[c.campo]?.(testo);
        if (!url) { td.textContent = testo; continue; }
        const a = el('a', null, testo); // colonna con collegamento (es. CUP → OpenCUP)
        collegamento(a, url);
        a.addEventListener('dblclick', e => e.stopPropagation()); // il doppio clic sul link non sposta la mappa
        td.append(a);
      }
      tr.addEventListener('focusin', () => {
        if (rigaAttiva === r.chiave) return;
        const prec = rigaPer(rigaAttiva);
        if (prec) prec.tabIndex = -1;
        rigaAttiva = r.chiave;
        tr.tabIndex = 0;
      });
      if (inRiepilogo(s)) {
        tr.title = t('tabella.riepilogo.torna');
        tr.addEventListener('click', e => {
          if (e.target.closest('input, a')) return;
          tornaAlleRighe(s, r);
        });
      } else {
        tr.addEventListener('dblclick', () => vaiA(map, r));
      }
      tr.addEventListener('keydown', e => tastiRiga(e, s, r, tr, chiavi));
    });
    corpo.append(tabella);
    const totale = inRiepilogo(s) ? s._totaleGruppi : s.righe.length;
    annuncio.textContent = inRiepilogo(s)
      ? t('tabella.annuncio.gruppi', { n: righe.length, m: totale, sel: s.sel.sel.size })
      : t('tabella.annuncio.righe', { n: righe.length, m: totale, sel: s.sel.sel.size });
  }

  const rigaPer = chiave => corpo.querySelector(`[data-chiave="${CSS.escape(chiave)}"]`);

  function tastiRiga(e, s, r, tr, chiavi) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const vicina = e.key === 'ArrowDown' ? tr.nextElementSibling : tr.previousElementSibling;
      if (!vicina) return;
      const chiave = vicina.dataset.chiave;
      if (e.shiftKey) {
        // primo Maiusc+freccia: la riga di partenza fa parte dell'intervallo
        const base = s.sel.ultimo == null ? { ...s.sel, ultimo: r.chiave } : s.sel;
        s.sel = commutaRiga(base, chiave, chiavi, true);
        dopoSelezione(s);
        rigaPer(chiave)?.focus(); // la griglia è stata ridisegnata: il focus va rimesso
      } else vicina.focus();
    } else if (e.key === ' ') {
      e.preventDefault();
      s.sel = commutaRiga(s.sel, r.chiave, chiavi, false);
      dopoSelezione(s);
      rigaPer(r.chiave)?.focus();
    } else if (e.key === 'Enter') {
      if (inRiepilogo(s)) tornaAlleRighe(s, r); else vaiA(map, r);
    }
  }

  function evidenziaSelezione(s) {
    const firma = firmaEvidenza(s);
    if (firma === ultimaEvidenza) return; // niente setData inutili: rimetterebbero in moto idle
    ultimaEvidenza = firma;
    const scelte = s.righe.filter(r => s.sel.sel.has(r.chiave));
    if (scelte.length) evidenziaRighe(map, scelte, s.sorgente.colore); else cancellaEvidenza(map);
  }

  function disegna() {
    const s = stato.get(corrente);
    ultimaFirma = firmaVista(stato.values(), corrente, accesa);
    disegnaSchede();
    disegnaBarra(s);
    disegnaGriglia(s);
    evidenziaSelezione(s);
  }

  // --- apertura e chiusura ---
  function apri() {
    if (aperto) return;
    aperto = true;
    cassetto.hidden = false;
    impostaAltezza(parseInt(cassetto.style.height, 10));
    bottone.setAttribute('aria-pressed', 'true');
    map.on('moveend', rinviaAggiorna);
    map.on('idle', rinviaAggiorna);
    aggiorna(true);
  }
  function chiudi() {
    if (!aperto) return;
    aperto = false;
    ultimaFirma = null;
    ultimaEvidenza = null;
    clearTimeout(rinvio);
    cassetto.hidden = true;
    document.body.style.setProperty('--tabella-h', '0px');
    bottone.setAttribute('aria-pressed', 'false');
    map.off('moveend', rinviaAggiorna);
    map.off('idle', rinviaAggiorna);
    if (strumenti.modo()) strumenti.imposta(null);
    cancellaEvidenza(map);
    sincronizzaColore();
  }
  const commuta = () => (aperto ? chiudi() : apri());
  bottone.addEventListener('click', commuta);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && aperto && strumenti.modo()) { strumenti.imposta(null); disegnaBarra(stato.get(corrente)); }
  });

  return { apri, chiudi, commuta, aperta: () => aperto, elemento: cassetto };
}
