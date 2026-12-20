// Usa la mappa della pagina (con i layer accesi dal pannello) come sorgente dello Spaccato: la porta sul cerchio in un
// riquadro di misura fissa, fotografa ogni strato, legge le geometrie dei suoi elementi e poi la rimette com'era.
import { layerDaInterrogare } from '../core/strati-3d-modello.js';
import { ORTOFOTO, ATTRIBUZIONE_ORTOFOTO, urlOrtofoto } from '../aggiungi/ortofoto.js';
import { zoomPer, latoPer, tingiSdf, eGrappolo, valoreStep } from './modello.js';
import { bolloGrappolo } from './spilli.js';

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

// Le zone grandi si fotografano da lontano, sotto il `minzoom` di alcuni layer: la soglia dei soli layer richiesti si
// abbassa per la durata della lettura. Restituisce la funzione che la rimette.
export function sbloccaZoom(map, livelli) {
  const zoom = map.getZoom();
  const chiusi = livelli.map(id => map.getLayer(id)).filter(l => l && l.minzoom > zoom)
    .map(l => [l.id, l.minzoom, l.maxzoom ?? 24]);
  for (const [id, , max] of chiusi) map.setLayerZoomRange(id, 0, max);
  return () => { for (const [id, min, max] of chiusi) if (map.getLayer(id)) map.setLayerZoomRange(id, min, max); };
}

// I simboli si possono leggere solo dopo il posizionamento, che arriva dopo il caricamento della sorgente. Il tetto serve
// perché con gli strati in tempo reale `idle` può non scattare.
const posati = map => new Promise(ok => {
  const fine = () => { clearTimeout(timer); map.off('idle', fine); ok(); };
  const timer = setTimeout(fine, 1500);
  map.once('idle', fine);
  map.triggerRepaint();
});

export function creaSonda(map) {
  const contenitore = map.getContainer();
  // solo le vettoriali: un tile raster mancante (fuori copertura) non deve far saltare l'attesa
  const rotte = new Set();
  map.on('error', e => { if (e.sourceId && map.getSource(e.sourceId)?.type === 'vector') rotte.add(e.sourceId); });
  let prima = null; // vista e rilievo da rimettere alla chiusura
  const tele = new Map(); // immagine e colori → canvas

  const colore = (testo, altrimenti) => String(testo ?? '').match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? altrimenti;
  // il canvas di un'immagine dello stile; le SDF prendono qui il colore e l'alone che avevano in mappa
  function telaImmagine(nome, pittura) {
    const immagine = map.getImage(nome);
    if (!immagine) return null;
    const tinte = immagine.sdf ? [colore(pittura['icon-color'], [0, 0, 0]), colore(pittura['icon-halo-color'], [255, 255, 255])] : null;
    const chiave = JSON.stringify([nome, tinte]);
    if (!tele.has(chiave)) {
      const { width, height, data } = immagine.data;
      const c = Object.assign(document.createElement('canvas'), { width, height });
      c.getContext('2d').putImageData(new ImageData(tinte ? tingiSdf(data, ...tinte) : new Uint8ClampedArray(data), width, height), 0, 0);
      tele.set(chiave, c);
    }
    // le sagome SDF hanno molto margine attorno: un po' più grandi, per leggersi accanto ai grappoli
    const pr = (immagine.pixelRatio || 1) / (immagine.sdf ? 1.4 : 1);
    return { tela: tele.get(chiave), largo: immagine.data.width / pr, alto: immagine.data.height / pr };
  }

  // il segnaposto di una feature di un layer di simboli, con l'immagine e lo scarto che ha in mappa
  function daFeature(f) {
    const disposizione = f.layer.layout ?? {};
    const nome = String(disposizione['icon-image']?.name ?? disposizione['icon-image'] ?? '');
    const immagine = nome && telaImmagine(nome, f.layer.paint ?? {});
    if (!immagine) return null;
    const scarto = Array.isArray(disposizione['icon-offset']) ? disposizione['icon-offset'] : [0, 0];
    return { ...immagine, nome, lngLat: f.geometry.coordinates, scarto };
  }

  // Gli alberi dei grappoli di una sorgente: a ogni nodo i figli, fino ai punti singoli.
  async function alberi(id, idSorgente, icone) {
    const sorgente = map.getSource(idSorgente);
    const colore = map.getPaintProperty(id, 'circle-color'), raggio = map.getPaintProperty(id, 'circle-radius');
    const foglie = [], visti = new Set();
    const nodo = async f => {
      const lngLat = f.geometry.coordinates, n = f.properties.point_count;
      const tinta = String(valoreStep(colore, n ?? 1) ?? '#4a5d8a');
      if (!n) {
        const foglia = { lngLat, tinta, proprieta: f.properties };
        foglie.push(foglia);
        return foglia;
      }
      const figli = await sorgente.getClusterChildren(f.properties.cluster_id);
      const disco = Number(valoreStep(raggio, n)) || 14;
      return { lngLat, scarto: [0, 0], numero: n, tinta, disco, ...bolloGrappolo(n, tinta, disco), figli: await Promise.all(figli.map(nodo)) };
    };
    const radici = map.querySourceFeatures(idSorgente, { filter: map.getFilter(id) })
      .filter(f => !visti.has(f.properties.cluster_id) && visti.add(f.properties.cluster_id));
    const albero = await Promise.all(radici.map(nodo));
    await vesti(foglie, icone);
    return albero;
  }

  // Le icone dei punti chiusi nei grappoli non sono in mappa: si mettono per un momento in una sorgente senza grappoli,
  // con lo stesso stile, così le calcola MapLibre.
  async function vesti(foglie, icone) {
    const SORGENTE = 'sp-foglie';
    const stile = map.getStyle().layers.filter(l => icone.includes(l.id));
    const aggiunti = [];
    if (stile.length && foglie.length) {
      map.addSource(SORGENTE, { type: 'geojson', data: { type: 'FeatureCollection', features: foglie.map((f, i) => ({ type: 'Feature', properties: { ...f.proprieta, sp_i: i }, geometry: { type: 'Point', coordinates: f.lngLat } })) } });
      for (const l of stile) {
        const id = `${SORGENTE}-${l.id}`;
        const { minzoom, maxzoom, 'source-layer': _, ...resto } = l;
        map.addLayer({ ...resto, id, source: SORGENTE, layout: { ...l.layout, visibility: 'visible', 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
        aggiunti.push(id);
      }
    }
    try {
      if (aggiunti.length) {
        await attendi(map, rotte, 10000, new Set(aggiunti));
        await posati(map);
        for (const f of map.queryRenderedFeatures({ layers: aggiunti })) {
          const foglia = foglie[f.properties.sp_i], spillo = foglia && daFeature(f);
          if (spillo) Object.assign(foglia, spillo, { lngLat: foglia.lngLat });
        }
      }
    } finally {
      for (const id of aggiunti) map.removeLayer(id);
      if (map.getSource(SORGENTE)) map.removeSource(SORGENTE);
    }
    // senza un'icona (strati a cerchi) resta un bollino del colore del grappolo
    for (const f of foglie) {
      delete f.proprieta;
      if (!f.tela) Object.assign(f, { scarto: [0, 0] }, bolloGrappolo(null, f.tinta, 7));
    }
  }

  // Aspetta che i simboli siano tutti in mappa: ogni strato con dei punti deve averne, e il loro numero non deve più
  // crescere. Su un computer lento o con tanti strati un solo posizionamento non basta, e un'icona letta troppo presto
  // resterebbe stampata sul disco.
  async function simboli(icone) {
    if (!icone.length) return;
    const inArrivo = () => icone.some(id => {
      const { source, sourceLayer } = map.getLayer(id);
      return !map.queryRenderedFeatures({ layers: [id] }).length
        && map.querySourceFeatures(source, { sourceLayer, filter: map.getFilter(id) ?? undefined }).some(f => f.geometry.type === 'Point');
    });
    const limite = performance.now() + 12000;
    for (let prima = -1; performance.now() < limite;) {
      await posati(map);
      const n = map.queryRenderedFeatures({ layers: icone }).length;
      if (n === prima && !inArrivo()) return;
      prima = n;
    }
  }

  return {
    // `soloFoto`: senza dati da leggere non serve allargare il riquadro per arrivare allo zoom dei PMTiles
    async prepara(centro, raggio, soloFoto = false) {
      prima ??= { camera: { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() }, terreno: map.getTerrain?.() };
      contenitore.classList.add('sp-riquadro');
      const lato = soloFoto ? LATO : latoPer(centro.lat, raggio, LATO);
      contenitore.style.width = contenitore.style.height = lato > LATO ? `${lato}px` : '';
      map.resize();
      if (prima.terreno) map.setTerrain(null);
      map.jumpTo({ center: [centro.lng, centro.lat], zoom: zoomPer(centro.lat, raggio, lato), bearing: 0, pitch: 0 });
      await attendi(map, rotte, 20000);
    },
    ripristina() {
      if (!prima) return;
      contenitore.classList.remove('sp-riquadro');
      contenitore.style.width = contenitore.style.height = '';
      map.resize();
      if (prima.terreno) map.setTerrain(prima.terreno);
      map.jumpTo(prima.camera);
      prima = null;
    },
    // gli angoli di ciò che si sta fotografando: ai bordi di Palermo `maxBounds` può spostare l'inquadratura chiesta
    angoli() {
      const b = map.getBounds();
      return { sudOvest: [b.getWest(), b.getSouth()], nordEst: [b.getEast(), b.getNorth()] };
    },
    // I punti con un'icona e i grappoli, da mettere in piedi nella pila. Come `volumi`: accende i layer, legge e rimette
    // tutto com'era. Un grappolo porta con sé l'albero dei suoi figli, che il clic nella pila apre.
    async spilli(livelli) {
      const grappoli = livelli.filter(id => eGrappolo(map.getFilter(id)));
      const icone = livelli.filter(id => !grappoli.includes(id) && map.getLayer(id)?.type === 'symbol' && map.getLayoutProperty(id, 'icon-image')
        && (map.getLayoutProperty(id, 'symbol-placement') ?? 'point') === 'point');
      if (!icone.length && !grappoli.length) return { elenco: [], layer: [], tolti: [] };
      const accesi = [...icone, ...grappoli];
      const prima = accesi.map(id => [id, map.getLayoutProperty(id, 'visibility') ?? 'visible']);
      for (const id of accesi) map.setLayoutProperty(id, 'visibility', 'visible');
      const richiudi = sbloccaZoom(map, accesi);
      try {
        await attendi(map, rotte, 15000, new Set(accesi));
        await simboli(icone);
        const visti = new Set(), conSpilli = new Set();
        const elenco = !icone.length ? [] : map.queryRenderedFeatures({ layers: icone }).flatMap(f => {
          if (f.geometry.type !== 'Point') return [];
          const spillo = daFeature(f);
          if (!spillo) return [];
          conSpilli.add(f.layer.id);
          const chiave = `${spillo.nome}/${spillo.lngLat[0].toFixed(6)}/${spillo.lngLat[1].toFixed(6)}`;
          if (visti.has(chiave)) return []; // la stessa feature da due tile
          visti.add(chiave);
          return [spillo];
        });
        for (const id of grappoli) {
          const layer = map.getLayer(id);
          if (layer.type === 'circle') elenco.push(...await alberi(id, layer.source, icone.filter(k => map.getLayer(k).source === layer.source)));
        }
        return { elenco, layer: [...conSpilli], tolti: grappoli };
      } finally {
        richiudi();
        for (const [id, v] of prima) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v);
      }
    },
    // solo i layer indicati, copiati dal canvas WebGL (si legge solo subito dopo un render); poi tutto torna com'era
    async cattura(livelli, daLeggere = [], senzaIcona = []) {
      // getLayersOrder e non getStyle: lo stile non elenca i layer `custom` (i 3D tiles), che finirebbero in ogni scatto
      const stati = map.getLayersOrder().map(id => [id, map.getLayoutProperty(id, 'visibility') ?? 'visible']);
      const richiudi = sbloccaZoom(map, [...livelli, ...daLeggere]);
      // i layer `*-hit` sono trasparenti e restano accesi: senza, MapLibre scarta i tile dei dati e non c'è più nulla da leggere
      for (const [id] of stati) map.setLayoutProperty(id, 'visibility', livelli.includes(id) || id.endsWith('-hit') ? 'visible' : 'none');
      // le icone che staranno in piedi non si stampano sul disco; le scritte dello stesso layer sì
      const opacita = senzaIcona.map(id => [id, map.getPaintProperty(id, 'icon-opacity')]);
      for (const id of senzaIcona) map.setPaintProperty(id, 'icon-opacity', 0);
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
        richiudi();
        for (const [id, v] of opacita) if (map.getLayer(id)) map.setPaintProperty(id, 'icon-opacity', v);
        for (const [id, v] of stati) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v);
      }
    },
    // i volumi estrusi di un piano, con altezza e colore già calcolati dalla mappa (così il tema è quello di mappa.html).
    // Va chiamata con la mappa in posizione: accende i layer, li legge e rimette tutto com'era.
    async volumi(livelli) {
      const prima = livelli.map(id => [id, map.getLayoutProperty(id, 'visibility') ?? 'visible']);
      for (const id of livelli) map.setLayoutProperty(id, 'visibility', 'visible');
      const richiudi = sbloccaZoom(map, livelli);
      try {
        await attendi(map, rotte, 15000, new Set(livelli));
        return map.queryRenderedFeatures({ layers: livelli }).map(f => {
          const p = f.layer.paint ?? {};
          return {
            id: f.id, properties: f.properties, geometry: f.geometry, sourceLayer: `${f.source}/${f.sourceLayer ?? ''}`,
            volume: {
              altezza: Number(p['fill-extrusion-height'] ?? 0), base: Number(p['fill-extrusion-base'] ?? 0),
              colore: String(p['fill-extrusion-color'] ?? '#000000'),
              // la vista fotorealistica porta a 0 i volumi sulla mappa: nella pila devono vedersi lo stesso
              opacita: Number(p['fill-extrusion-opacity'] ?? 1) || 0.85,
            },
          };
        });
      } finally {
        richiudi();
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
