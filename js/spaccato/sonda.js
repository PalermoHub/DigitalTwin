// Mappa-sonda dello Spaccato 3D: sta fuori schermo, carica i moduli della mappa così come sono e da lì si ricavano
// l'immagine di ogni strato, le geometrie dei suoi elementi e la scheda del punto. La mappa principale non c'entra.
import { STILE_AVVIO, CENTRO, impostaCatalogo } from '../core/config.js';
import { caricaCatalogo } from '../core/catalogo.js';
import { ORTOFOTO, ATTRIBUZIONE_ORTOFOTO, urlOrtofoto } from '../aggiungi/ortofoto.js';
import territorio from '../layers/territorio.js';
import edifici from '../layers/edifici.js';
import { zoomPer } from './modello.js';

export const LATO = 1200; // px: lato del riquadro fotografato (vedi css/spaccato.css)
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
export const FOTO = { type: 'raster', tiles: [urlOrtofoto(ORTOFOTO[0])], tileSize: 256, maxzoom: ORTOFOTO[0].max, attribution: ATTRIBUZIONE_ORTOFOTO };

// ortofoto della Regione; se il server non risponde si passa (una volta) a Esri
export function ripiegoFoto(map, sorgente) {
  let fatto = false;
  map.on('error', e => {
    if (fatto || e.sourceId !== sorgente) return;
    fatto = true;
    map.getSource(sorgente).setTiles([ESRI]);
  });
}

// Attende che le sorgenti dei layer accesi siano caricate, con un tetto. Non si usa `idle`: basta una sorgente
// che non risponde (in `rotte`) perché non scatti mai.
const attendi = (map, rotte, ms) => new Promise(ok => {
  const inizio = performance.now();
  let giri = 0;
  const timer = setInterval(() => {
    const usate = new Set(map.getStyle().layers
      .filter(l => l.source && (map.getLayoutProperty(l.id, 'visibility') ?? 'visible') !== 'none'
        && map.getZoom() >= (l.minzoom ?? 0)).map(l => l.source));
    const pronte = [...usate].every(id => rotte.has(id) || map.isSourceLoaded(id));
    giri = pronte ? giri + 1 : 0;
    if (giri >= 3 || performance.now() - inizio > ms) { clearInterval(timer); ok(); }
    else map.triggerRepaint();
  }, 120);
});

export async function creaSonda(contenitore) {
  const catalogo = await caricaCatalogo().catch(() => null);
  if (catalogo) impostaCatalogo(catalogo);
  const map = new maplibregl.Map({
    container: contenitore, style: STILE_AVVIO, center: CENTRO, zoom: 15, interactive: false, fadeDuration: 0,
    pixelRatio: 1, attributionControl: false,
  });
  await new Promise(ok => map.once('load', ok));
  // solo le vettoriali: un tile raster mancante (fuori copertura) non deve far saltare l'attesa
  const rotte = new Set();
  map.on('error', e => { if (e.sourceId && map.getSource(e.sourceId)?.type === 'vector') rotte.add(e.sourceId); });
  map.addSource('base-foto', FOTO);
  map.addLayer({ id: 'base-foto', type: 'raster', source: 'base-foto', layout: { visibility: 'none' } });
  ripiegoFoto(map, 'base-foto');
  const moduli = [territorio, edifici];
  for (const m of moduli) m.aggiungiSorgenti(map);
  for (const m of moduli) m.aggiungiLayer(map);

  return {
    map, moduli, rotte,
    async prepara(centro, raggio) {
      map.jumpTo({ center: [centro.lng, centro.lat], zoom: zoomPer(centro.lat, raggio, LATO), bearing: 0, pitch: 0 });
      await attendi(map, rotte, 20000);
    },
    // solo i layer indicati, copiati dal canvas WebGL (si legge solo subito dopo un render); poi tutto torna com'era
    async cattura(livelli) {
      const prima = map.getStyle().layers.map(l => [l.id, map.getLayoutProperty(l.id, 'visibility') ?? 'visible']);
      // i layer `*-hit` sono trasparenti e restano accesi: senza, MapLibre scarta i tile dei dati e non c'è più nulla da leggere
      for (const [id] of prima) map.setLayoutProperty(id, 'visibility', livelli.includes(id) || id.endsWith('-hit') ? 'visible' : 'none');
      try {
        await attendi(map, rotte, 15000);
        return await new Promise(ok => {
          map.once('render', () => {
            const sorgente = map.getCanvas();
            const c = document.createElement('canvas');
            c.width = sorgente.width; c.height = sorgente.height;
            c.getContext('2d').drawImage(sorgente, 0, 0);
            ok(c);
          });
          map.triggerRepaint();
        });
      } finally {
        for (const [id, v] of prima) map.setLayoutProperty(id, 'visibility', v);
      }
    },
    features(strato) {
      return strato.livelliDati.flatMap(sourceLayer => map.querySourceFeatures(strato.sorgente, { sourceLayer })
        .map(f => ({ id: f.id, properties: f.properties, geometry: f.geometry, sourceLayer })));
    },
    // porta la sonda sul punto, abbastanza vicina da avere tutti i dati, e vi fa il clic che apre la scheda
    async clic(lngLat, idStrato, ancoraValido) {
      map.jumpTo({ center: lngLat, zoom: 18 });
      await attendi(map, rotte, 6000);
      if (!ancoraValido()) return;
      map.fire('click', { point: map.project(lngLat), lngLat: new maplibregl.LngLat(lngLat.lng, lngLat.lat), strati: [idStrato] });
    },
  };
}
