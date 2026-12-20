import { aggiorna3D } from '../core/mappa.js';
import { segnala } from '../core/pannello.js';
import { pmt } from '../core/config.js';
import { EDIFICATO_NEUTRAL } from '../core/palette.js';
import { EDIFICI_3D_CHIARO } from '../core/colori-3d.js';
import { primo, righe } from '../core/scheda-util.js';
import { rigaUso } from './scheda-uso.js';
import { contaOrientamenti, coloriEdifici, edificiInVista, famiglie, orientaVista, rosaOrientamenti } from './edifici-orientamenti.js';
import { coloraEdifici3d, espressioneColori } from '../core/colori-3d.js';
import { t } from '../core/i18n.js';

let opacitaVolumi = null; // opacità dei volumi grigi prima di accendere i tile fotorealistici

// Rosa degli orientamenti nella legenda: visibile finché è acceso uno degli strati degli edifici (2D, 3D, fotorealistico);
// si ricalcola quando la mappa si ferma, perché gli edifici in vista cambiano.
// L'interruttore in legenda accende o spegne rosa e colori: con l'interruttore acceso le impronte (2D, volumi 3D, fotorealistico)
// si colorano per famiglia di orientamento, con la stessa mappa fid → colore dei volumi (core/colori-3d.js).
let legenda = null, corpo = null, mappa = null, timer = null, interruttore = true;
const accesi = new Set();

function colora(perFid) {
  if (!mappa) return;
  coloraEdifici3d(mappa, 'orientamenti', perFid);
  if (mappa.getLayer('edifici-2d')) mappa.setPaintProperty('edifici-2d', 'fill-color', perFid?.size ? espressioneColori(new Map([['orientamenti', perFid]]), EDIFICATO_NEUTRAL) : EDIFICATO_NEUTRAL);
}

function aggiornaRosa() {
  if (!legenda || !corpo || legenda.hidden || !mappa) return;
  if (!interruttore) { corpo.replaceChildren(); colora(null); return; }
  const f = edificiInVista(mappa);
  const c = f.length ? contaOrientamenti(f) : null;
  corpo.replaceChildren(rosaOrientamenti(c));
  // nello Spaccato 3D comanda la pila, non la mappa nascosta: l'azimut lo lascia scritto sul contenitore
  orientaVista(corpo, Number(corpo.closest('[data-azimut]')?.dataset.azimut ?? mappa.getBearing()));
  colora(c?.validi ? coloriEdifici(c.assi, famiglie(c.settori)) : null);
}

function programma() { clearTimeout(timer); timer = setTimeout(aggiornaRosa, 400); }

function mostraRosa(id, attivo) {
  attivo ? accesi.add(id) : accesi.delete(id);
  if (!legenda) return;
  legenda.hidden = !accesi.size;
  if (accesi.size) programma(); else colora(null);
}

function creaLegenda() {
  legenda = document.createElement('div');
  legenda.className = 'legenda lg-edifici';
  legenda.hidden = true;
  const riga = document.createElement('div');
  riga.className = 'rosa-interruttore';
  const cas = document.createElement('button');
  cas.type = 'button'; cas.setAttribute('role', 'switch'); cas.id = 'edifici-orientamenti-on'; cas.className = 'rosa-switch';
  cas.setAttribute('aria-checked', String(interruttore));
  const testo = document.createElement('span');
  testo.textContent = t('edifici.rosa.interruttore');
  const alterna = () => { interruttore = !interruttore; cas.setAttribute('aria-checked', String(interruttore)); aggiornaRosa(); };
  cas.addEventListener('click', alterna);
  testo.addEventListener('click', alterna);
  riga.append(cas, testo);
  corpo = document.createElement('div');
  legenda.append(riga, corpo);
  document.getElementById('legende').append(legenda);
}

export default {
  id: 'edifici',
  titolo: 'Edifici',
  argomento: { titolo: 'Edifici', descrizione: 'Impronte degli edifici, anche in 3D, con stima della popolazione per edificio.' },
  aggiungiSorgenti(map) {
    map.addSource('edificato', { type: 'vector', url: pmt('edifici/edificato_pop.pmtiles') });
  },
  aggiungiLayer(map) {
    mappa = map;
    map.on('moveend', programma);
    map.on('rotate', () => orientaVista(corpo, map.getBearing())); // la rosa gira con la mappa, senza ridisegnarsi
    map.on('sourcedata', e => { if (e.sourceId === 'edificato' && e.isSourceLoaded && accesi.size) programma(); });
    map.addLayer({
      id: 'edifici-2d', type: 'fill', source: 'edificato', 'source-layer': 'edificato', minzoom: 12,
      layout: { visibility: 'none' },
      paint: { 'fill-color': EDIFICATO_NEUTRAL, 'fill-opacity': 0.8, 'fill-outline-color': '#9aa0a6' },
    });
    map.addLayer({
      id: 'edifici-3d', type: 'fill-extrusion', source: 'edificato', 'source-layer': 'edificato', minzoom: 12,
      layout: { visibility: 'none' },
      paint: {
        'fill-extrusion-color': EDIFICI_3D_CHIARO,
        // altezza ignota (assente o 0): 6 m, lo stesso valore con cui sono calcolate le ombre (dati/ombre)
        'fill-extrusion-height': ['case', ['<=', ['coalesce', ['get', 'altezza'], 0], 0], 6, ['get', 'altezza']],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.85,
      },
    });
    map.addLayer({
      id: 'edifici-hit', type: 'fill', source: 'edificato', 'source-layer': 'edificato', minzoom: 12,
      paint: { 'fill-opacity': 0 },
    });
  },
  strati: [{
    id: 'edificato', etichetta: 'Edificato (da zoom 12)', layers: ['edifici-2d'], attivo: false,
    suCambio(attivo) { mostraRosa('edificato', attivo); },
  }, {
    id: 'edifici3d', etichetta: 'Edifici 3D (da zoom 12)', layers: ['edifici-3d'], attivo: false,
    suCambio(attivo, map) { aggiorna3D(map); mostraRosa('edifici3d', attivo); },
  }, {
    // Google Photorealistic 3D Tiles dentro la mappa (layer custom, stessa scena e stesso depth buffer degli edifici 3D). Mentre sono accesi
    // i volumi grigi si rendono invisibili (restano visibili per il resto del codice): coprirebbero la mesh. I colori per fid passano alla mesh.
    id: 'edifici-foto', etichetta: 'Edifici fotorealistici (3D tiles)', layers: [], attivo: false,
    async suCambio(attivo, map) {
      const casella = document.getElementById('strato-edifici-foto');
      try {
        const { creaLayerFotorealistico, ID_FOTO } = await import('./foto-mappa.js');
        if (attivo && !map.getLayer(ID_FOTO)) {
          map.addLayer(await creaLayerFotorealistico(map), 'edifici-hit');
          opacitaVolumi = map.getPaintProperty('edifici-3d', 'fill-extrusion-opacity');
          map.setPaintProperty('edifici-3d', 'fill-extrusion-opacity', 0);
        } else if (!attivo && map.getLayer(ID_FOTO)) {
          map.removeLayer(ID_FOTO);
          map.setPaintProperty('edifici-3d', 'fill-extrusion-opacity', opacitaVolumi ?? 0.85);
        }
      } catch (err) {
        if (casella) casella.checked = false;
        segnala(err.message);
      }
      aggiorna3D(map);
      mostraRosa('edifici-foto', Boolean(casella?.checked));
    },
  }],
  legendaPannello: '.lg-edifici', // legenda sotto lo strato nel pannello (core/legenda-pannello.js)
  pannello: creaLegenda,
  scheda: {
    layers: ['edifici-hit'],
    tooltip: true,
    voci(trovati) {
      const f = primo(trovati, 'edifici-hit');
      if (!f) return [];
      const p = f.properties;
      return [{
        chiave: 'edificio',
        peso: 30,
        strato: 'edificato',
        titolo: 'Edificio',
        icona: 'edificio',
        gruppi: [{ righe: [
          ...righe([['Altezza', p.altezza != null ? `${Number(p.altezza).toFixed(1)} m` : null]]),
          rigaUso(p.occupancy), // UNK è debole: monumenti, scuole e seggi lo migliorano nella stessa scheda
          ...righe([['Residenti (stima)', p.pop_stim != null ? Math.round(p.pop_stim) : null]]),
        ].filter(Boolean) }],
      }];
    },
  },
};
