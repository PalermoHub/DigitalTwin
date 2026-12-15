import { pmt, urlDati } from '../core/config.js';
import { primo, righe } from '../core/scheda-util.js';
import { registraTooltip } from '../core/tooltip.js';
import { CONFINI_LEVEL_KEYS, confiniStyle, sezioniColors } from '../core/palette.js';
import { STRATI_ZONA, EVIDENZIA_ZONA, SCELTA_ZONA } from '../core/zone.js';
import { livelloBersaglio, zoneCliccabili } from '../core/analisi-territorio-stato.js';

export const SRC_SEZIONI = 'sezioni';
const SRC_AMAP = 'amap-distretti';
const ROSSO_AMAP = '#d32f2f';
const FONTE_AMAP = 'Fonte: AMAP S.p.A. — Distretti idrici di Palermo';

const RIGHE = [['upl', 'UPL', 'UPL'], ['quartieri', 'Quartiere', 'Quartiere'], ['circoscrizioni', 'Circoscrizione', 'Circoscrizione']];
const STRATO_CONFINI = { circ: 'circoscrizioni', quart: 'quartieri', upl: 'upl' };

// Livello di confine su cui il clic sceglie la zona: il primo sotto la zona scelta con il confine acceso (null se non c'è).
function livelloCliccabile(map) {
  if (!zoneCliccabili()) return null;
  const valore = id => document.getElementById(id)?.value ?? '';
  const scelto = ['upl', 'quart', 'circ'].find(l => valore({ circ: 'f-circ', quart: 'f-quart', upl: 'f-upl' }[l])) ?? '';
  return livelloBersaglio(scelto, l => map.getLayoutProperty(`confini-${STRATO_CONFINI[l]}`, 'visibility') === 'visible');
}

// Tooltip con i livelli di confine attivi, come nell'app palermo_popolazione (sezione di quello condiviso, in fondo).
function collegaTooltip(map) {
  registraTooltip(map, e => {
    const props = map.queryRenderedFeatures(e.point, { layers: [STRATI_ZONA.upl] })[0]?.properties;
    const righe = [];
    for (const [livello, campo, nome] of RIGHE) {
      if (props?.[campo] && map.getLayoutProperty(`confini-${livello}`, 'visibility') === 'visible') {
        righe.push([nome, props[campo]]);
      }
    }
    const amap = map.getLayoutProperty('confini-amap', 'visibility') === 'visible'
      ? map.queryRenderedFeatures(e.point, { layers: ['amap-distretti-hit'] })[0]?.properties?.DISTRETTO : null;
    if (amap) righe.push(['Distretto AMAP', amap]);
    if (!righe.length) return null;
    const html = document.createElement('div');
    html.className = 'confini-tooltip';
    righe.forEach(([nome, valore]) => {
      const riga = document.createElement('div');
      riga.className = 'tooltip-riga';
      const et = document.createElement('span');
      et.textContent = nome;
      const val = document.createElement('b');
      val.textContent = valore;
      riga.append(et, val);
      html.append(riga);
    });
    // in «Analizza il territorio» la zona cliccabile sotto il cursore mostra il mirino di selezione
    const figlio = livelloCliccabile(map);
    const cursore = !!figlio && map.queryRenderedFeatures(e.point, { layers: [STRATI_ZONA[figlio]] }).length > 0;
    return { contenuto: html, ...(cursore ? { cursore: 'crosshair' } : {}) };
  }, 10);
}

const ATTIVI = { circoscrizioni: true, quartieri: false, upl: false };

export default {
  id: 'confini',
  titolo: 'Confini',
  argomento: { titolo: 'Confini amministrativi', descrizione: 'Circoscrizioni, quartieri, UPL e sezioni di censimento.' },
  aggiungiSorgenti(map) {
    map.addSource('confini', { type: 'vector', url: pmt('popolazione/confini_amministrativi.pmtiles') });
    map.addSource(SRC_AMAP, { type: 'geojson', data: urlDati('amap/amap_distretti.geojson') });
    map.addSource(SRC_SEZIONI, {
      type: 'vector',
      url: pmt('popolazione/geo_sezioni_2021.pmtiles'),
      promoteId: { sezioni: 'SEZ21_ID' },
    });
  },
  aggiungiLayer(map) {
    // maschera dei filtri di zona: schiarisce tutto fuori dalla zona scelta (filtro impostato da core/zone.js)
    map.addLayer({
      id: 'filtro-maschera', type: 'fill', source: 'confini', 'source-layer': 'upl',
      layout: { visibility: 'none' }, paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.72 },
    });
    // evidenziazione al passaggio del mouse e della zona scelta: i filtri sono impostati da core/analisi-territorio.js
    for (const [strati, opacita] of [[SCELTA_ZONA, 0.22], [EVIDENZIA_ZONA, 0.32]]) {
      for (const [livello, id] of Object.entries(strati)) {
        map.addLayer({
          id, type: 'fill', source: 'confini', 'source-layer': STRATO_CONFINI[livello],
          filter: ['==', ['get', 'Circoscrizione'], ''],
          paint: { 'fill-color': '#f5a623', 'fill-opacity': opacita, 'fill-outline-color': '#b45309' },
        });
      }
    }
    // stessi colori, spessori e tratti dell'app palermo_popolazione (tema chiaro);
    // l'ordine delle chiavi è l'ordine dei layer (l'ultimo sta sopra)
    for (const livello of CONFINI_LEVEL_KEYS) {
      const stile = confiniStyle(livello, false);
      const paint = { 'line-color': stile.color, 'line-width': stile.width };
      if (stile.dash) paint['line-dasharray'] = stile.dash;
      map.addLayer({
        id: `confini-${livello}`, type: 'line', source: 'confini', 'source-layer': livello,
        layout: { visibility: ATTIVI[livello] ? 'visible' : 'none' }, paint,
      });
    }
    // fill invisibile per il tooltip (come nell'app palermo_popolazione)
    map.addLayer({ id: 'confini-upl-fill', type: 'fill', source: 'confini', 'source-layer': 'upl', paint: { 'fill-opacity': 0 } });
    // altri due fill invisibili: la tabella dati legge da qui circoscrizioni e quartieri anche con il tratto spento
    for (const livello of ['circoscrizioni', 'quartieri']) {
      map.addLayer({ id: `confini-${livello}-hit`, type: 'fill', source: 'confini', 'source-layer': livello, paint: { 'fill-opacity': 0 } });
    }
    collegaTooltip(map);
    // distretti idrici AMAP: linea rossa appena più spessa di quella delle UPL (1,2)
    map.addLayer({
      id: 'confini-amap', type: 'line', source: SRC_AMAP,
      layout: { visibility: 'none', 'line-join': 'round' }, paint: { 'line-color': ROSSO_AMAP, 'line-width': 2 },
    });
    // fill invisibile e sempre presente: la scheda del luogo legge il distretto anche a strato spento
    map.addLayer({ id: 'amap-distretti-hit', type: 'fill', source: SRC_AMAP, paint: { 'fill-opacity': 0 } });
    map.addLayer({
      id: 'confini-sezioni-hit', type: 'fill', source: SRC_SEZIONI, 'source-layer': 'sezioni', minzoom: 13, paint: { 'fill-opacity': 0 },
    });
    map.addLayer({
      id: 'confini-sezioni', type: 'line', source: SRC_SEZIONI, 'source-layer': 'sezioni', minzoom: 13,
      layout: { visibility: 'none' },
      paint: { 'line-color': sezioniColors(false).border, 'line-width': 0.5 },
    });
  },
  scheda: {
    layers: ['amap-distretti-hit'],
    voci(trovati) {
      const distretto = primo(trovati, 'amap-distretti-hit')?.properties?.DISTRETTO;
      if (!distretto) return [];
      return [{
        chiave: 'amap-distretto', peso: 12, strato: 'amap-distretti', titolo: 'Distretto idrico', icona: 'fontanella', badge: 'AMAP',
        gruppi: [{ righe: righe([['Distretto', distretto]]) }],
        fonte: FONTE_AMAP,
      }];
    },
  },
  strati: [
    { id: 'circoscrizioni', etichetta: 'Circoscrizioni', layers: ['confini-circoscrizioni'], attivo: true },
    { id: 'quartieri', etichetta: 'Quartieri', layers: ['confini-quartieri'], attivo: false },
    { id: 'upl', etichetta: 'UPL (unità di primo livello)', layers: ['confini-upl'], attivo: false },
    { id: 'amap-distretti', etichetta: 'Distretti idrici AMAP', layers: ['confini-amap'], attivo: false },
    { id: 'sezioni', etichetta: 'Sezioni di censimento (da zoom 13)', layers: ['confini-sezioni'], attivo: false },
  ],
};
