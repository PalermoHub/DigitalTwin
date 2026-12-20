// «Analizza il territorio»: interruttore che fa scendere a clic da circoscrizione a quartiere a UPL e mostra,
// per gli strati accesi, i dati precalcolati della zona (dati/territorio/zone-statistiche.json).
// `creaAnalisi` è il controller, con tutto ciò che tocca mappa e DOM iniettato (si prova da node);
// `collegaAnalisiTerritorio` lo collega alla mappa, ai filtri di zona di zone.js e al pannello.
import { livelloFigli, livelloBersaglio, dentroZona, percorso, chiaveDaProprieta, chiaviFigli, zoneCliccabili } from './analisi-territorio-stato.js';
import { zoneAttive, caricaZone, collegaInterruttoreZone, EVENTO_ZONE } from './zone-cliccabili.js';
import { schedeAttive, disegnaScheda } from './analisi-territorio-schede.js';
import { LIVELLI, STRATI_ZONA, EVIDENZIA_ZONA, SCELTA_ZONA } from './zone.js';
import { t } from './i18n.js';

export function creaAnalisi({ imposta, corrente, caricaDati, mostraConfini, ripristinaConfini, aggiorna }) {
  let acceso = false;
  let stato = { livello: '', chiave: '' };
  let attivi = new Set();
  let promessa = null;
  let dati = null;
  let errore = false;

  const confiniDa = zona => mostraConfini(livelloFigli(zona.livello) ?? 'upl');

  function emetti() {
    const zonaDati = dati && (stato.livello === '' ? dati.zone.citta : dati.zone[stato.livello]?.[stato.chiave]);
    aggiorna({
      acceso, errore, caricamento: acceso && !dati && !errore,
      percorso: percorso(stato.livello, stato.chiave),
      figli: livelloFigli(stato.livello) !== null,
      schede: acceso && zonaDati ? schedeAttive(zonaDati, attivi) : [],
    });
  }

  return {
    acceso: () => acceso,
    async accendi() {
      acceso = true;
      stato = corrente();
      confiniDa(stato);
      errore = false;
      emetti();
      promessa ??= caricaDati();
      try {
        dati = await promessa;
      } catch {
        promessa = null; // al prossimo giro si riprova
        errore = true;
      }
      emetti();
    },
    spegni() {
      acceso = false;
      ripristinaConfini();
      imposta('circ', '', false); // toglie filtro e maschera di zona
      emetti();
    },
    // clic su una feature del livello figlio: scende solo dentro la zona corrente, e mai oltre le UPL
    suClic(figlio, props) {
      if (!acceso || figlio !== livelloFigli(stato.livello)) return;
      const chiave = chiaveDaProprieta(figlio, props);
      if (!chiave) return;
      if (stato.livello !== '' && !chiaviFigli(stato.livello, stato.chiave).includes(chiave)) return;
      imposta(figlio, chiave);
    },
    suCambioZona(zona) {
      stato = zona;
      if (!acceso) return;
      confiniDa(stato);
      emetti();
    },
    suStrati(insieme) {
      attivi = insieme;
      if (acceso) emetti();
    },
  };
}

// ---- collegamento a mappa e pagina ----

const LAYER = { circ: 'confini-circoscrizioni', quart: 'confini-quartieri', upl: 'confini-upl' };
const CASELLA = { circ: 'circoscrizioni', quart: 'quartieri', upl: 'upl' };
const HIT = STRATI_ZONA;
const HOVER = EVIDENZIA_ZONA;
const SCELTA = SCELTA_ZONA;
const FILTRO_VUOTO = ['==', ['get', 'Circoscrizione'], ''];
const CAMPI_ZONA = { circ: ['Circoscrizione'], quart: ['Circoscrizione', 'Quartiere'], upl: ['Circoscrizione', 'Quartiere', 'UPL'] };

// Filtro MapLibre del layer di evidenziazione per la zona con queste proprietà (null se incomplete).
export function filtroEvidenza(livello, props) {
  const campi = CAMPI_ZONA[livello];
  if (!campi || !campi.every(c => props?.[c])) return null;
  const condizioni = campi.map(c => ['==', ['get', c], props[c]]);
  return condizioni.length === 1 ? condizioni[0] : ['all', ...condizioni];
}

// Stesso filtro dalla chiave di zona di zone.js (es. «IV|Altarello|Altarello - Tasca Lanza»).
export function filtroEvidenzaChiave(livello, chiave) {
  const campi = CAMPI_ZONA[livello];
  const parti = String(chiave ?? '').split('|');
  if (!campi || parti.length !== campi.length || parti.some(v => !v)) return null;
  const condizioni = campi.map((c, i) => ['==', ['get', c], parti[i]]);
  return condizioni.length === 1 ? condizioni[0] : ['all', ...condizioni];
}

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = testo;
  return e;
}

function disegnaPannello(pannello, vista, vai) {
  pannello.hidden = !vista.acceso;
  if (!vista.acceso) { pannello.replaceChildren(); return; }
  const nav = el('nav', 'analisi-percorso');
  nav.setAttribute('aria-label', t('analisi.percorso.aria'));
  vista.percorso.forEach((v, i) => {
    const ultimo = i === vista.percorso.length - 1;
    const b = el(ultimo ? 'span' : 'button', ultimo ? 'analisi-percorso-qui' : 'analisi-percorso-vai', v.etichetta);
    if (!ultimo) { b.type = 'button'; b.addEventListener('click', () => vai(v)); }
    nav.append(b);
    if (!ultimo) nav.append(el('span', 'analisi-percorso-sep', '›'));
  });
  const corpo = [nav];
  if (vista.figli) corpo.push(el('p', 'analisi-nota', t('analisi.aiuto')));
  if (vista.errore) corpo.push(el('p', 'analisi-nota analisi-errore', t('analisi.errore')));
  else if (vista.caricamento) corpo.push(el('p', 'analisi-nota', t('analisi.caricamento')));
  else if (!vista.schede.length) corpo.push(el('p', 'analisi-nota', t('analisi.nessuno')));
  corpo.push(...vista.schede.map(disegnaScheda));
  pannello.replaceChildren(...corpo);
}

const stratiAccesi = () => new Set([...document.querySelectorAll('input[id^="strato-"]:checked')].map(i => i.id.slice('strato-'.length)));

export function collegaAnalisiTerritorio(map, { zone, interruttore, pannello, cliccabile = () => true }) {
  let originali = null; // visibilità dei confini prima dell'accensione
  let evidenziato = null; // { livello, filtro } della zona sotto il cursore
  let scelto = null; // { livello, filtro } della zona scelta (resta evidenziata)
  let mioCursore = false; // il cursore lo rimettiamo a posto solo se l'abbiamo cambiato noi
  const analisi = creaAnalisi({
    imposta: zone.imposta,
    corrente: zone.corrente,
    caricaDati: async () => {
      const { urlDati } = await import('./config.js'); // config.js legge window: import tardivo
      const r = await fetch(urlDati('territorio/zone-statistiche.json'));
      if (!r.ok) throw new Error('zone-statistiche');
      return r.json();
    },
    mostraConfini(figlio) {
      originali ??= Object.fromEntries(LIVELLI.map(l => [l, map.getLayoutProperty(LAYER[l], 'visibility')]));
      const fino = LIVELLI.indexOf(figlio);
      LIVELLI.forEach((l, i) => map.setLayoutProperty(LAYER[l], 'visibility', i <= fino ? 'visible' : 'none'));
    },
    ripristinaConfini() {
      if (originali) LIVELLI.forEach(l => map.setLayoutProperty(LAYER[l], 'visibility', originali[l] ?? 'none'));
      originali = null;
    },
    aggiorna: vista => disegnaPannello(pannello, vista, v => {
      azzeraEvidenza();
      if (v.livello === '') zone.imposta('circ', ''); else zone.imposta(v.livello, v.chiave);
    }),
  });

  const canvas = map.getCanvas();
  function azzeraEvidenza() {
    if (evidenziato) {
      if (map.getLayer(HOVER[evidenziato.livello])) map.setFilter(HOVER[evidenziato.livello], FILTRO_VUOTO);
      evidenziato = null;
    }
    if (mioCursore) { canvas.style.cursor = ''; mioCursore = false; }
  }
  function evidenziaZona(livello, props) {
    const filtro = filtroEvidenza(livello, props);
    if (!filtro) return azzeraEvidenza();
    if (evidenziato && evidenziato.livello !== livello) {
      if (map.getLayer(HOVER[evidenziato.livello])) map.setFilter(HOVER[evidenziato.livello], FILTRO_VUOTO);
      evidenziato = null;
    }
    if (!evidenziato || JSON.stringify(evidenziato.filtro) !== JSON.stringify(filtro)) {
      if (map.getLayer(HOVER[livello])) map.setFilter(HOVER[livello], filtro);
      evidenziato = { livello, filtro };
    }
    canvas.style.cursor = 'crosshair';
    mioCursore = true;
  }
  function azzeraScelta() {
    if (scelto) {
      if (map.getLayer(SCELTA[scelto.livello])) map.setFilter(SCELTA[scelto.livello], FILTRO_VUOTO);
      scelto = null;
    }
  }
  function evidenziaScelta(zona) {
    const filtro = zona?.livello && zona?.chiave ? filtroEvidenzaChiave(zona.livello, zona.chiave) : null;
    if (scelto && (!filtro || scelto.livello !== zona.livello)) {
      if (map.getLayer(SCELTA[scelto.livello])) map.setFilter(SCELTA[scelto.livello], FILTRO_VUOTO);
      scelto = null;
    }
    if (!filtro) return;
    if (!scelto || JSON.stringify(scelto.filtro) !== JSON.stringify(filtro)) {
      if (map.getLayer(SCELTA[zona.livello])) map.setFilter(SCELTA[zona.livello], filtro);
      scelto = { livello: zona.livello, filtro };
    }
  }

  // Con l'interruttore spento la discesa resta fluida: scegliendo una zona si accende il confine del livello figlio
  // (dalla stessa casella del tab Confini) e, risalendo, si spengono solo quelli accesi da qui.
  const rivelati = new Set();
  function accendiCasella(livello, acceso) {
    const casella = document.getElementById(`strato-${CASELLA[livello]}`);
    if (!casella || casella.checked === acceso) return;
    casella.checked = acceso;
    casella.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function rivelaFiglio(zona) {
    if (analisi.acceso() || !zoneCliccabili()) return; // in analisi i confini li gestisce mostraConfini
    const figlio = livelloFigli(zona.livello);
    for (const l of [...rivelati]) {
      // restano accese le linee fino al livello figlio (o, alle UPL, fino alla zona scelta); risalendo si spengono le più profonde
      if (LIVELLI.indexOf(l) > LIVELLI.indexOf(figlio ?? zona.livello)) { accendiCasella(l, false); rivelati.delete(l); }
    }
    if (zona.livello && figlio && map.getLayoutProperty(LAYER[figlio], 'visibility') !== 'visible') { accendiCasella(figlio, true); rivelati.add(figlio); }
  }
  // a ogni cambio di zona (anche dai menu o dalla ricerca) si aggiorna l'evidenza della zona scelta
  const cambiaZona = analisi.suCambioZona;
  analisi.suCambioZona = z => { cambiaZona(z); evidenziaScelta(z); rivelaFiglio(z); };
  evidenziaScelta(zone.corrente());

  // La zona cliccabile sotto il punto: il primo livello sotto la zona scelta con il confine acceso (sempre, anche a interruttore spento)
  // e solo tra le zone dentro quella scelta.
  function bersaglio(e) {
    if (!cliccabile(e) || !zoneCliccabili()) return null;
    const corrente = zone.corrente();
    const figlio = livelloBersaglio(corrente.livello, l => map.getLayer(LAYER[l]) && map.getLayoutProperty(LAYER[l], 'visibility') === 'visible');
    if (!figlio) return null;
    const props = map.queryRenderedFeatures(e.point, { layers: [HIT[figlio]] })[0]?.properties;
    const chiave = chiaveDaProprieta(figlio, props);
    if (!chiave || !dentroZona(corrente.livello, corrente.chiave, props)) return null;
    return { figlio, chiave, props };
  }

  // «Selezione automatica del territorio»: spenta, i poligoni non evidenziano né filtrano (resta «Analizza il territorio»)
  const zoneSwitch = document.getElementById('zone-switch');
  const archivio = (() => { try { return window.localStorage; } catch { return null; } })();
  if (zoneSwitch) collegaInterruttoreZone(zoneSwitch, archivio);
  document.addEventListener(EVENTO_ZONE, () => { if (!zoneAttive()) azzeraEvidenza(); });
  caricaZone(archivio);

  interruttore.addEventListener('click', () => {
    const acceso = interruttore.getAttribute('aria-checked') !== 'true';
    interruttore.setAttribute('aria-checked', String(acceso));
    if (acceso) { analisi.suStrati(stratiAccesi()); analisi.accendi(); } else {
      analisi.spegni();
      azzeraEvidenza();
      azzeraScelta();
    }
  });
  document.addEventListener('change', e => {
    if (e.target?.id?.startsWith('strato-')) analisi.suStrati(stratiAccesi());
    if (['f-circ', 'f-quart', 'f-upl'].includes(e.target?.id)) azzeraEvidenza(); // la zona scelta cambia il livello cliccabile
  });
  document.getElementById('filtri-chips')?.addEventListener('click', azzeraEvidenza);
  map.on('click', e => {
    // un clic sceglie un solo livello per volta (niente discesa a cascata in un colpo)
    const b = bersaglio(e);
    if (b) { if (analisi.acceso()) analisi.suClic(b.figlio, b.props); else zone.imposta(b.figlio, b.chiave); }
    azzeraEvidenza();
  });
  // al passaggio del mouse la zona che si può cliccare si evidenzia e il cursore diventa un mirino
  map.on('mousemove', e => {
    const b = bersaglio(e);
    if (!b) return azzeraEvidenza();
    evidenziaZona(b.figlio, b.props);
  });
  map.on('mouseout', azzeraEvidenza);
  // in modalità analisi il clic su una zona sceglie la zona e non apre la scheda del luogo
  analisi.clicRiservato = e => !!bersaglio(e);
  return analisi;
}
