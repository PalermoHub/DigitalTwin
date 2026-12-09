import { t as tr } from '../core/i18n.js';
import { TOKEN_ION, ASSET_GOOGLE, OFFSET_GEOIDE_M } from './trasporto-fotorealistico-config.js';
import { mezziInScena } from './trasporto-scena-mezzi.js';
import { DIMENSIONI } from './trasporto-simulazione.js';

// Vista fotorealistica dei mezzi: Three.js + 3d-tiles-renderer con i Google 3D Tiles (via Cesium ion). I tile sono solo lo sfondo visivo:
// la quota dei mezzi viene dal profilo del tracciato (DTM + gallerie/ponti), mai dalla mesh.

// Chiave i18n del messaggio per una causa d'errore (status HTTP dell'ion, o null per rete/altro).
export function messaggioErrore(status, tokenPresente) {
  if (!tokenPresente) return 'foto.errToken';
  if (status === 401 || status === 403) return 'foto.errRifiutato';
  if (status === 429) return 'foto.errQuota';
  return 'foto.errRete';
}

const CAPIENZA = 4000; // istanze per tipo di mezzo
const FATTORE = 2.5; // i mezzi si ingrandiscono: in scala reale da lontano non si vedono
const INTERVALLO_MEZZI_MS = 200; // le posizioni si ricalcolano 5 volte al secondo (come la simulazione, ma più fitta per la fluidità)

const el = (tag, classe, testo) => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = testo;
  return e;
};

// Controlla il token con l'API ion prima di caricare la scena: dà un errore chiaro invece di una scena vuota.
async function verificaToken() {
  if (!TOKEN_ION) throw new Error(tr(messaggioErrore(null, false)));
  let r;
  try {
    r = await fetch(`https://api.cesium.com/v1/assets/${ASSET_GOOGLE}/endpoint`, { headers: { Authorization: `Bearer ${TOKEN_ION}` } });
  } catch {
    throw new Error(tr(messaggioErrore(null, true)));
  }
  if (!r.ok) throw new Error(tr(messaggioErrore(r.status, true)));
}

export async function apriFotorealistico({ mappa, contenitore = document.body, leggiMezzi, leggiProfili, aChiusura }) {
  await verificaToken();
  const THREE = await import('../vendor/three.module.min.js');
  const L = await import('../vendor/3d-tiles-renderer.module.min.js');

  const velo = el('div', 'trasporto-foto');
  Object.assign(velo.style, { position: 'fixed', inset: '0', zIndex: '1000', background: '#9db4c8' });
  const chiudiBtn = el('button', 'trasporto-foto-chiudi', tr('foto.chiudi'));
  chiudiBtn.type = 'button';
  chiudiBtn.setAttribute('aria-label', tr('foto.chiudi'));
  Object.assign(chiudiBtn.style, { position: 'absolute', top: '12px', right: '12px', zIndex: '2', padding: '8px 14px', cursor: 'pointer' });
  const credito = el('div', 'trasporto-foto-credito');
  Object.assign(credito.style, { position: 'absolute', right: '8px', bottom: '6px', zIndex: '2', font: '11px sans-serif', color: '#fff', textShadow: '0 0 3px #000', maxWidth: '70vw', textAlign: 'right' });
  const messaggio = el('div', 'trasporto-foto-messaggio');
  messaggio.setAttribute('role', 'status');
  Object.assign(messaggio.style, { position: 'absolute', left: '12px', bottom: '12px', zIndex: '2', font: '13px sans-serif', color: '#fff', textShadow: '0 0 3px #000' });
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  velo.append(renderer.domElement, chiudiBtn, credito, messaggio);
  contenitore.append(velo);

  const scena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 1, 160000);
  const adatta = () => {
    const w = velo.clientWidth || innerWidth, h = velo.clientHeight || innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  adatta();
  addEventListener('resize', adatta);

  const centro = mappa.getCenter();
  const lat0 = centro.lat * Math.PI / 180, lon0 = centro.lng * Math.PI / 180;
  const tiles = new L.TilesRenderer();
  tiles.registerPlugin(new L.CesiumIonAuthPlugin({ apiToken: TOKEN_ION, assetId: ASSET_GOOGLE, autoRefreshToken: true }));
  const draco = new L.DRACOLoader();
  draco.setDecoderPath(new URL('../vendor/draco/', import.meta.url).href);
  const gltf = new L.GLTFLoader(tiles.manager);
  gltf.setDRACOLoader(draco);
  tiles.manager.addHandler(/\.(gltf|glb)$/g, gltf);
  tiles.setLatLonToYUp(lat0, lon0); // Y = alto, X = nord, Z = est, con l'origine sul punto di vista
  tiles.errorTarget = 12; // meno dettaglio = meno tile = meno quota consumata
  tiles.setCamera(camera);
  tiles.setResolutionFromRenderer(camera, renderer);
  scena.add(tiles.group);
  tiles.addEventListener('load-error', () => { messaggio.textContent = tr('foto.errRete'); });

  const distanza = Math.min(1500, Math.max(150, 300 * 2 ** (17 - mappa.getZoom())));
  camera.position.set(-distanza, distanza * 0.7, 0);
  camera.lookAt(0, 60, 0);
  const controlli = new L.EnvironmentControls(scena, camera, renderer.domElement, tiles);
  controlli.enableDamping = true;

  scena.add(new THREE.AmbientLight(0xffffff, 1.6));
  const sole = new THREE.DirectionalLight(0xffffff, 1.4);
  sole.position.set(-300, 500, 200);
  scena.add(sole);

  // Mezzi: una InstancedMesh per tipo, figlia del gruppo dei tile (stesso riferimento ECEF). Il suo punto zero sta sul centro della vista:
  // le istanze sono relative a quel punto, perché a 6,4 milioni di metri dal centro della Terra un float32 sbaglia di mezzo metro.
  const ellissoide = tiles.ellipsoid;
  const origine = ellissoide.getCartographicToPosition(lat0, lon0, 0, new THREE.Vector3());
  const mesh = {};
  for (const tipo of Object.keys(DIMENSIONI)) {
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); // la base poggia sulla strada
    const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial(), CAPIENZA);
    m.frustumCulled = false;
    m.count = 0;
    m.position.copy(origine);
    tiles.group.add(m);
    mesh[tipo] = m;
  }
  const E = new THREE.Vector3(), N = new THREE.Vector3(), U = new THREE.Vector3(), P = new THREE.Vector3();
  const avanti = new THREE.Vector3(), su = new THREE.Vector3(), destra = new THREE.Vector3(), colore = new THREE.Color(), mat = new THREE.Matrix4();
  const disponi = lista => {
    for (const m of Object.values(mesh)) m.count = 0;
    for (const v of lista) {
      const m = mesh[DIMENSIONI[v.tipo] ? v.tipo : 'bus'];
      if (m.count >= CAPIENZA) continue;
      const [lun, lar, alt] = DIMENSIONI[v.tipo] ?? DIMENSIONI.bus;
      const lat = v.lat * Math.PI / 180, lon = v.lng * Math.PI / 180, b = v.bearing * Math.PI / 180;
      ellissoide.getEastNorthUpAxes(lat, lon, E, N, U, P);
      ellissoide.getCartographicToPosition(lat, lon, v.quotaM, P);
      P.sub(origine);
      avanti.copy(N).multiplyScalar(Math.cos(b)).addScaledVector(E, Math.sin(b)); // direzione di marcia sul piano orizzontale
      su.copy(U).multiplyScalar(Math.cos(v.inclinazione)).addScaledVector(avanti, -Math.sin(v.inclinazione));
      avanti.multiplyScalar(Math.cos(v.inclinazione)).addScaledVector(U, Math.sin(v.inclinazione));
      destra.crossVectors(su, avanti);
      mat.makeBasis(destra.multiplyScalar(lar * FATTORE), su.multiplyScalar(alt * FATTORE), avanti.multiplyScalar(lun * Math.min(FATTORE, 1.6)));
      mat.setPosition(P);
      m.setMatrixAt(m.count, mat);
      m.setColorAt(m.count, colore.set(v.colore));
      m.count++;
    }
    for (const m of Object.values(mesh)) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  };

  let ultimoCalcolo = 0, ultimoCredito = 0, raf = 0, chiuso = false;
  const ciclo = ora => {
    if (chiuso) return;
    raf = requestAnimationFrame(ciclo);
    if (document.hidden) return;
    if (ora - ultimoCalcolo > INTERVALLO_MEZZI_MS) {
      ultimoCalcolo = ora;
      disponi(mezziInScena(leggiMezzi(), leggiProfili(), OFFSET_GEOIDE_M));
    }
    if (ora - ultimoCredito > 1000) {
      ultimoCredito = ora;
      credito.textContent = [tr('foto.attribuzione'), ...tiles.getAttributions().map(a => a.value).filter(Boolean)].join(' · ');
    }
    controlli.update();
    camera.updateMatrixWorld();
    tiles.setCamera(camera);
    tiles.update();
    renderer.render(scena, camera);
  };
  raf = requestAnimationFrame(ciclo);

  const chiudi = () => {
    if (chiuso) return;
    chiuso = true;
    cancelAnimationFrame(raf);
    removeEventListener('resize', adatta);
    removeEventListener('keydown', suTasto);
    controlli.dispose();
    tiles.dispose();
    for (const m of Object.values(mesh)) { m.geometry.dispose(); m.material.dispose(); m.dispose(); }
    draco.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    velo.remove();
    aChiusura?.();
  };
  const suTasto = e => { if (e.key === 'Escape') chiudi(); };
  addEventListener('keydown', suTasto);
  chiudiBtn.addEventListener('click', chiudi);
  chiudiBtn.focus();
  return { chiudi };
}
