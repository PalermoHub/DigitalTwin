import { aggiorna3D } from '../core/mappa.js';
import { segnala } from '../core/pannello.js';
import { pmt } from '../core/config.js';
import { EDIFICATO_NEUTRAL } from '../core/palette.js';
import { EDIFICI_3D_CHIARO } from '../core/colori-3d.js';
import { primo, righe } from '../core/scheda-util.js';
import { rigaUso } from './scheda-uso.js';

let opacitaVolumi = null; // opacità dei volumi grigi prima di accendere i tile fotorealistici

export default {
  id: 'edifici',
  titolo: 'Edifici',
  argomento: { titolo: 'Edifici', descrizione: 'Impronte degli edifici, anche in 3D, con stima della popolazione per edificio.' },
  aggiungiSorgenti(map) {
    map.addSource('edificato', { type: 'vector', url: pmt('edifici/edificato_pop.pmtiles') });
  },
  aggiungiLayer(map) {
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
  }, {
    id: 'edifici3d', etichetta: 'Edifici 3D (da zoom 12)', layers: ['edifici-3d'], attivo: false,
    suCambio(attivo, map) { aggiorna3D(map); },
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
    },
  }],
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
