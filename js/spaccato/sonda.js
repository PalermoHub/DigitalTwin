// Usa la mappa della pagina (con i layer accesi dal pannello) come sorgente dello Spaccato: la porta sul cerchio in un
// riquadro di misura fissa, fotografa ogni strato, legge le geometrie dei suoi elementi e poi la rimette com'era.
import { layerDaInterrogare } from '../core/strati-3d-modello.js';
import { ORTOFOTO, ATTRIBUZIONE_ORTOFOTO, urlOrtofoto } from '../aggiungi/ortofoto.js';
import { zoomPer } from './modello.js';

export const LATO = 1200; // px: lato del riquadro fotografato (vedi .sp-riquadro in css/spaccato.css)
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
// che non risponde (in `rotte`) perché non scatti mai. Con `solo` si aspettano le sorgenti di quei layer: gli strati
// in tempo reale, che si ricaricano di continuo, non fanno attendere le catture degli altri.
const attendi = (map, rotte, ms, solo = null) => new Promise(ok => {
  const inizio = performance.now();
  let giri = 0;
  const timer = setInterval(() => {
    const usate = new Set(map.getStyle().layers
      .filter(l => l.source && (!solo || solo.has(l.id)) && (map.getLayoutProperty(l.id, 'visibility') ?? 'visible') !== 'none'
        && map.getZoom() >= (l.minzoom ?? 0)).map(l => l.source));
    const pronte = [...usate].every(id => rotte.has(id) || map.isSourceLoaded(id));
    giri = pronte ? giri + 1 : 0;
    if (giri >= 3 || performance.now() - inizio > ms) { clearInterval(timer); ok(); }
    else map.triggerRepaint();
  }, 120);
});

export function creaSonda(map) {
  const contenitore = map.getContainer();
  // solo le vettoriali: un tile raster mancante (fuori copertura) non deve far saltare l'attesa
  const rotte = new Set();
  map.on('error', e => { if (e.sourceId && map.getSource(e.sourceId)?.type === 'vector') rotte.add(e.sourceId); });
  let prima = null; // vista e rilievo da rimettere alla chiusura

  return {
    async prepara(centro, raggio) {
      prima ??= { camera: { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() }, terreno: map.getTerrain?.() };
      contenitore.classList.add('sp-riquadro');
      map.resize();
      if (prima.terreno) map.setTerrain(null);
      map.jumpTo({ center: [centro.lng, centro.lat], zoom: zoomPer(centro.lat, raggio, LATO), bearing: 0, pitch: 0 });
      await attendi(map, rotte, 20000);
    },
    ripristina() {
      if (!prima) return;
      contenitore.classList.remove('sp-riquadro');
      map.resize();
      if (prima.terreno) map.setTerrain(prima.terreno);
      map.jumpTo(prima.camera);
      prima = null;
    },
    // solo i layer indicati, copiati dal canvas WebGL (si legge solo subito dopo un render); poi tutto torna com'era
    async cattura(livelli, daLeggere = []) {
      const stati = map.getStyle().layers.map(l => [l.id, map.getLayoutProperty(l.id, 'visibility') ?? 'visible']);
      // i layer `*-hit` sono trasparenti e restano accesi: senza, MapLibre scarta i tile dei dati e non c'è più nulla da leggere
      for (const [id] of stati) map.setLayoutProperty(id, 'visibility', livelli.includes(id) || id.endsWith('-hit') ? 'visible' : 'none');
      try {
        await attendi(map, rotte, 15000, new Set([...livelli, ...daLeggere]));
        return await new Promise(ok => {
          map.once('render', () => {
            const sorgente = map.getCanvas();
            const c = document.createElement('canvas');
            // il disco è quadrato: LATO per lato, anche sugli schermi ad alta densità
            const k = Math.min(1, 1800 / sorgente.width);
            c.width = Math.round(sorgente.width * k); c.height = Math.round(sorgente.height * k);
            c.getContext('2d').drawImage(sorgente, 0, 0, c.width, c.height);
            ok(c);
          });
          map.triggerRepaint();
        });
      } finally {
        for (const [id, v] of stati) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v);
      }
    },
    // i volumi estrusi di un piano, con altezza e colore già calcolati dalla mappa (così il tema è quello di mappa.html).
    // Va chiamata con la mappa in posizione: accende i layer, li legge e rimette tutto com'era.
    async volumi(livelli) {
      const prima = livelli.map(id => [id, map.getLayoutProperty(id, 'visibility') ?? 'visible']);
      for (const id of livelli) map.setLayoutProperty(id, 'visibility', 'visible');
      try {
        await attendi(map, rotte, 15000, new Set(livelli));
        return map.queryRenderedFeatures({ layers: livelli }).map(f => {
          const p = f.layer.paint ?? {};
          return {
            id: f.id, properties: f.properties, geometry: f.geometry, sourceLayer: `${f.source}/${f.sourceLayer ?? ''}`,
            volume: {
              altezza: Number(p['fill-extrusion-height'] ?? 0), base: Number(p['fill-extrusion-base'] ?? 0),
              colore: String(p['fill-extrusion-color'] ?? '#000000'), opacita: Number(p['fill-extrusion-opacity'] ?? 1),
            },
          };
        });
      } finally {
        for (const [id, v] of prima) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v);
      }
    },
    // le geometrie di un piano: dai layer vettoriali o GeoJSON suoi (e da quelli invisibili che usa la scheda)
    features(piano) {
      let livelli = layerDaInterrogare(piano).map(id => map.getLayer(id))
        .filter(l => l && ['vector', 'geojson'].includes(map.getSource(l.source)?.type));
      // le etichette ripetono i punti dei poligoni: contano solo se lo strato è fatto di soli simboli
      if (livelli.some(l => l.type !== 'symbol')) livelli = livelli.filter(l => l.type !== 'symbol');
      if (!livelli.length) return null; // strato fatto di sole immagini
      const lette = new Set();
      return livelli.flatMap(l => {
        const sourceLayer = l.sourceLayer ?? l['source-layer'], filter = map.getFilter(l.id);
        const chiave = `${l.source}/${sourceLayer}/${JSON.stringify(filter ?? null)}`;
        if (lette.has(chiave)) return [];
        lette.add(chiave);
        return map.querySourceFeatures(l.source, { sourceLayer, ...(filter ? { filter } : {}) })
          .map(f => ({ id: f.id, properties: f.properties, geometry: f.geometry, sourceLayer: `${l.source}/${sourceLayer ?? ''}` }));
      });
    },
    // porta la mappa sul punto, abbastanza vicina da avere tutti i dati, e vi fa il clic che apre la scheda
    async clic(lngLat, idStrato, ancoraValido) {
      map.jumpTo({ center: lngLat, zoom: 18 });
      await attendi(map, rotte, 6000);
      if (!ancoraValido()) return;
      map.fire('click', { point: map.project(lngLat), lngLat: new maplibregl.LngLat(lngLat.lng, lngLat.lat), strati: [idStrato] });
    },
  };
}
