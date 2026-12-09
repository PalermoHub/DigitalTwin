// Google Photorealistic 3D Tiles dentro la mappa principale: un layer MapLibre «custom» (come i prospetti) che disegna i tile con three.js
// nella stessa scena e nello stesso depth buffer degli edifici 3D. I tile stanno in coordinate ECEF (metri dal centro della Terra): il gruppo
// riceve una matrice che li porta nello spazio Mercator di MapLibre (origine sul centro della mappa all'accensione; piano ENU, quindi la
// curvatura terrestre sposta di ~2 m a 5 km dal centro). Sopra il tetto della mesh, i volumi degli edifici colorati dai layer (colori per fid).
import { TOKEN_ION, ASSET_GOOGLE, OFFSET_GEOIDE_M } from './trasporto-fotorealistico-config.js';
import { verificaToken } from './trasporto-fotorealistico.js';
import { t as tr } from '../core/i18n.js';
import { coloriAttiviEdifici3d, versioneColori3d } from '../core/colori-3d.js';
import { anelliEdifici, geometriaEdifici, puntiCampione, quantileFinito } from './trasporto-fotorealistico-edifici.js';

export const ID_FOTO = 'edifici-fotorealistici';
const QUOTA_PARTENZA_M = 400; // i raggi per il tetto partono da qui (altezza ellissoidica)
const VALIDITA_TETTO_MS = 6000; // i tile si affinano: la quota del tetto si rimisura
const PER_CICLO = 20; // edifici misurati a ogni giro

export async function creaLayerFotorealistico(mappa) {
  await verificaToken();
  const THREE = await import('../vendor/three.module.min.js');
  const L = await import('../vendor/3d-tiles-renderer.module.min.js');

  const centro = mappa.getCenter();
  const lat0 = centro.lat * Math.PI / 180, lon0 = centro.lng * Math.PI / 180;
  const origineMerc = maplibregl.MercatorCoordinate.fromLngLat(centro, 0);
  const s = origineMerc.meterInMercatorCoordinateUnits(); // un metro nello spazio Mercator

  let renderer, scena, camRender, camLod, tiles, draco, credito, sovrapposti, timerCredito, timerMossa;
  let edificiMappa = new Map(); // id → { id, anelli, props, tetto, quando }
  let versioneVista = -1, daMisurare = [], ultimaMisura = 0;
  const raggio = new THREE.Raycaster();
  const E = new THREE.Vector3(), N = new THREE.Vector3(), U = new THREE.Vector3(), P = new THREE.Vector3(), orig = new THREE.Vector3(), dir = new THREE.Vector3();
  const v4 = new THREE.Vector4(), invProj = new THREE.Matrix4(), tMerc = new THREE.Matrix4().makeTranslation(origineMerc.x, origineMerc.y, origineMerc.z);

  const leggiEdifici = () => {
    let nuovi = [];
    try { nuovi = anelliEdifici(mappa.querySourceFeatures('edificato', { sourceLayer: 'edificato' })); } catch { /* senza sorgente non c'è nulla da sovrapporre */ }
    const unione = new Map();
    for (const e of nuovi) unione.set(e.id, edificiMappa.get(e.id) ?? e); // chi è già misurato tiene la sua quota
    edificiMappa = unione;
    versioneVista = -1;
  };

  const quotaTerreno = (lng, lat) => (mappa.queryTerrainElevation?.({ lng, lat }) ?? 0) + OFFSET_GEOIDE_M;
  const ricostruisci = ellissoide => {
    versioneVista = versioneColori3d();
    const colori = coloriAttiviEdifici3d();
    const voci = [];
    daMisurare = [];
    for (const e of edificiMappa.values()) {
      const colore = colori.get(e.id);
      if (!colore) continue;
      voci.push({ ...e, colore });
      daMisurare.push(e);
    }
    sovrapposti.geometry.dispose();
    sovrapposti.geometry = geometriaEdifici(THREE, voci, { ellissoide, origine: sovrapposti.position, quotaTerreno });
  };

  // Quota del tetto sulla mesh: raggio verticale dall'alto; la distanza è in unità Mercator, da riportare in metri.
  const quotaMesh = (lng, lat, ellissoide) => {
    const la = lat * Math.PI / 180, lo = lng * Math.PI / 180;
    ellissoide.getEastNorthUpAxes(la, lo, E, N, U, P);
    ellissoide.getCartographicToPosition(la, lo, QUOTA_PARTENZA_M, orig).applyMatrix4(tiles.group.matrixWorld);
    dir.copy(U).transformDirection(tiles.group.matrixWorld).negate();
    raggio.set(orig, dir);
    const colpo = raggio.intersectObject(tiles.group, true).find(h => h.object.isMesh && h.object !== sovrapposti);
    const q = colpo ? QUOTA_PARTENZA_M - colpo.distance / s : NaN;
    return q > OFFSET_GEOIDE_M - 60 && q < QUOTA_PARTENZA_M ? q : NaN; // altrimenti non è un tetto (tile grossolani o assenti)
  };
  const misuraTetti = (ora, ellissoide) => {
    if (!daMisurare.length || ora - ultimaMisura < 400) return;
    ultimaMisura = ora;
    const scaduti = daMisurare.filter(e => ora - (e.quando ?? -1e9) > VALIDITA_TETTO_MS).sort((a, b) => (a.quando ?? -1e9) - (b.quando ?? -1e9));
    if (!scaduti.length) return;
    tiles.group.updateMatrixWorld();
    let cambiato = false;
    for (const e of scaduti.slice(0, PER_CICLO)) {
      const q = quantileFinito(puntiCampione(e.anelli[0]).map(([lng, lat]) => quotaMesh(lng, lat, ellissoide)), 0.75);
      e.quando = ora;
      if (Number.isFinite(q) && !(Math.abs(q - e.tetto) <= 0.5)) { e.tetto = q; cambiato = true; }
    }
    if (cambiato) versioneVista = -1;
  };

  // Punto, direzione e «su» della camera nello spazio della scena, ricavati dalla matrice di MapLibre (scena → clip).
  const dallaClip = (x, y, z, w) => { v4.set(x, y, z, w).applyMatrix4(invProj); return new THREE.Vector3(v4.x / v4.w, v4.y / v4.w, v4.z / v4.w); };
  const aggiornaCameraLod = () => {
    v4.set(0, 0, 1, 0).applyMatrix4(invProj);
    const occhio = new THREE.Vector3(v4.x / v4.w, v4.y / v4.w, v4.z / v4.w); // il punto di vista è l'unico con w=0 in clip
    const avanti = dallaClip(0, 0, 1, 1).sub(dallaClip(0, 0, -1, 1)).normalize();
    const su = dallaClip(0, 1, 0.5, 1).sub(dallaClip(0, 0, 0.5, 1));
    su.addScaledVector(avanti, -su.dot(avanti)).normalize();
    const w = renderer.domElement.clientWidth || 1, h = renderer.domElement.clientHeight || 1;
    camLod.position.copy(occhio);
    camLod.up.copy(su);
    camLod.lookAt(occhio.clone().add(avanti));
    camLod.aspect = w / h;
    camLod.fov = mappa.transform?.fov ?? 36.87;
    camLod.near = 1e-9;
    camLod.far = 1;
    camLod.updateProjectionMatrix();
    camLod.updateMatrixWorld(true);
    tiles.setCamera(camLod);
    tiles.setResolution(camLod, w, h);
  };

  return {
    id: ID_FOTO,
    type: 'custom',
    renderingMode: '3d',
    onAdd(map, gl) {
      scena = new THREE.Scene();
      camRender = new THREE.Camera();
      camLod = new THREE.PerspectiveCamera();
      scena.add(new THREE.AmbientLight(0xffffff, 1.6));
      const sole = new THREE.DirectionalLight(0xffffff, 1.4);
      sole.position.set(-0.3, 0.4, 0.9);
      scena.add(sole);

      tiles = new L.TilesRenderer();
      tiles.registerPlugin(new L.CesiumIonAuthPlugin({ apiToken: TOKEN_ION, assetId: ASSET_GOOGLE, autoRefreshToken: true }));
      draco = new L.DRACOLoader();
      draco.setDecoderPath(new URL('../vendor/draco/', import.meta.url).href);
      const gltf = new L.GLTFLoader(tiles.manager);
      gltf.setDRACOLoader(draco);
      tiles.manager.addHandler(/\.(gltf|glb)$/g, gltf);
      tiles.errorTarget = 12; // meno dettaglio = meno tile = meno quota consumata
      // La matrice speculare (y verso sud) e quella di MapLibre si annullano nel verso delle facce, ma three.js ne tiene conto da solo e le inverte:
      // a doppia faccia i tetti non spariscono. I materiali dei tile si creano al caricamento.
      tiles.addEventListener('load-model', e => { e.scene?.traverse(o => { if (o.material) o.material.side = THREE.DoubleSide; }); map.triggerRepaint(); });
      tiles.addEventListener('load-tile-set', () => map.triggerRepaint());

      // ECEF → scena: ENU sul centro (piano a quota OFFSET_GEOIDE_M, il livello del mare della mappa), poi metri → unità Mercator con y verso sud.
      const ellissoide = tiles.ellipsoid;
      ellissoide.getEastNorthUpAxes(lat0, lon0, E, N, U, P);
      ellissoide.getCartographicToPosition(lat0, lon0, OFFSET_GEOIDE_M, P);
      const riga = (a, k) => [k * a.x, k * a.y, k * a.z, -k * a.dot(P)];
      tiles.group.matrixAutoUpdate = false;
      tiles.group.matrix.set(...riga(E, s), ...riga(N, -s), ...riga(U, s), 0, 0, 0, 1);
      tiles.group.matrixWorldNeedsUpdate = true;
      scena.add(tiles.group);

      sovrapposti = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      sovrapposti.frustumCulled = false;
      sovrapposti.raycast = () => {};
      sovrapposti.renderOrder = 3;
      ellissoide.getCartographicToPosition(lat0, lon0, 0, sovrapposti.position);
      tiles.group.add(sovrapposti);

      renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;

      credito = document.createElement('div');
      credito.className = 'foto-mappa-credito';
      Object.assign(credito.style, { position: 'absolute', left: '270px', bottom: '8px', zIndex: '2', font: '11px sans-serif', color: '#fff', textShadow: '0 0 3px #000', maxWidth: '60%', pointerEvents: 'none' });
      map.getContainer().append(credito);
      timerCredito = setInterval(() => { credito.textContent = [tr('foto.attribuzione'), ...tiles.getAttributions().map(a => a.value).filter(Boolean)].join(' · '); }, 1000);
      leggiEdifici();
      map.on('moveend', this.suMossa = () => { clearTimeout(timerMossa); timerMossa = setTimeout(leggiEdifici, 600); });
    },
    render(gl, matrice) {
      const ora = performance.now();
      const proiezione = new THREE.Matrix4().fromArray(matrice).multiply(tMerc);
      camRender.projectionMatrix.copy(proiezione);
      camRender.projectionMatrixInverse.copy(proiezione).invert();
      invProj.copy(camRender.projectionMatrixInverse);
      tiles.group.updateMatrixWorld(true);
      aggiornaCameraLod();
      tiles.update();
      misuraTetti(ora, tiles.ellipsoid);
      if (versioneVista !== versioneColori3d()) ricostruisci(tiles.ellipsoid);
      renderer.resetState();
      renderer.render(scena, camRender);
      const { downloading = 0, parsing = 0 } = tiles.stats ?? {};
      if (downloading + parsing > 0) mappa.triggerRepaint();
    },
    onRemove(map) {
      map.off('moveend', this.suMossa);
      clearTimeout(timerMossa);
      clearInterval(timerCredito);
      credito?.remove();
      sovrapposti?.geometry.dispose();
      sovrapposti?.material.dispose();
      tiles?.dispose();
      draco?.dispose();
      scena = null;
    },
  };
}
