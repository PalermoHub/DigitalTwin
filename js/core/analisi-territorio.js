// «Analizza il territorio»: interruttore che fa scendere a clic da circoscrizione a quartiere a UPL e mostra,
// per gli strati accesi, i dati precalcolati della zona (dati/territorio/zone-statistiche.json).
// `creaAnalisi` è il controller, con tutto ciò che tocca mappa e DOM iniettato (si prova da node);
// `collegaAnalisiTerritorio` lo collega alla mappa, ai filtri di zona di zone.js e al pannello.
import { livelloFigli, chiaviFigli, percorso, chiaveDaProprieta } from './analisi-territorio-stato.js';
import { schedeAttive, disegnaScheda } from './analisi-territorio-schede.js';
import { LIVELLI } from './zone.js';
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
const HIT = { circ: 'confini-circoscrizioni-hit', quart: 'confini-quartieri-hit', upl: 'confini-upl-fill' };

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

export function collegaAnalisiTerritorio(map, { zone, interruttore, pannello }) {
  let originali = null; // visibilità dei confini prima dell'accensione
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
    aggiorna: vista => disegnaPannello(pannello, vista, v => (v.livello === '' ? zone.imposta('circ', '') : zone.imposta(v.livello, v.chiave))),
  });

  interruttore.addEventListener('click', () => {
    const acceso = interruttore.getAttribute('aria-checked') !== 'true';
    interruttore.setAttribute('aria-checked', String(acceso));
    if (acceso) { analisi.suStrati(stratiAccesi()); analisi.accendi(); } else analisi.spegni();
  });
  document.addEventListener('change', e => {
    if (e.target?.id?.startsWith('strato-')) analisi.suStrati(stratiAccesi());
  });
  map.on('click', e => {
    if (!analisi.acceso()) return;
    for (const figlio of LIVELLI) {
      const f = map.queryRenderedFeatures(e.point, { layers: [HIT[figlio]] })[0];
      if (f) analisi.suClic(figlio, f.properties);
    }
  });
  return analisi;
}
