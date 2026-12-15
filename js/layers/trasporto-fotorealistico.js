import { t as tr } from '../core/i18n.js';
import { TOKEN_ION, ASSET_GOOGLE, OFFSET_GEOIDE_M } from './trasporto-fotorealistico-config.js';
import { mezziInScena, fattoreVista, dimensioniMezzo, testoEtichetta } from './trasporto-scena-mezzi.js';
import { scegliQuota, puntoSuTracciato, quotaDaCampioni, PASSO_CAMPIONI_M } from './trasporto-quote-mesh.js';
import { quotaAllaDistanza } from './trasporto-quote.js';
import { DIMENSIONI } from './trasporto-simulazione.js';
import { colorePerTesto } from './trasporto-orari.js';
import { anelliEdifici, edificioInPunto, geometriaEdifici, altezzaEdificio, puntiCampione, quantileFinito } from './trasporto-fotorealistico-edifici.js';
import { coloriAttiviEdifici3d, versioneColori3d } from '../core/colori-3d.js';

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
const DISTANZA_MAX_M = 25000; // i mezzi più lontani non si disegnano
const RAGGIO_AGGANCIO_M = 4000; // entro questa distanza dalla camera la quota dei mezzi si corregge sulla mesh (strada reale, non il DTM)
const MAX_RAGGI = 120; // raggi per ricalcolo
const VALIDITA_CAMPIONI_MS = 8000;
const ALTEZZA_RAGGIO_M = 150; // il raggio parte da qui sopra la quota attesa: sopra i tetti più alti, altrimenti partirebbe dentro un edificio e non lo colpirebbe
const INTERVALLO_MEZZI_MS = 200; // le posizioni si ricalcolano 5 volte al secondo (come la simulazione, ma più fitta per la fluidità)

const el = (tag, classe, testo) => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = testo;
  return e;
};

// Controlla il token con l'API ion prima di caricare la scena: dà un errore chiaro invece di una scena vuota.
export async function verificaToken() {
  if (!TOKEN_ION) throw new Error(tr(messaggioErrore(null, false)));
  let r;
  try {
    r = await fetch(`https://api.cesium.com/v1/assets/${ASSET_GOOGLE}/endpoint`, { headers: { Authorization: `Bearer ${TOKEN_ION}` } });
  } catch {
    throw new Error(tr(messaggioErrore(null, true)));
  }
  if (!r.ok) throw new Error(tr(messaggioErrore(r.status, true)));
}

export async function apriFotorealistico({ mappa, contenitore = document.body, leggiMezzi = () => [], leggiProfili = () => new Map(), aChiusura }) {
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

  // Comandi a schermo (oltre al mouse): spostano, ruotano, inclinano e zoomano la camera. Tenendo premuto il pulsante il movimento si ripete.
  // Tutto avviene nel riferimento del mondo: la verticale è la direzione dal centro della Terra alla camera.
  const centroTerra = new THREE.Vector3(0, 0, 0).applyMatrix4(tiles.group.matrixWorld);
  const q = new THREE.Quaternion(), su0 = new THREE.Vector3(), f0 = new THREE.Vector3(), dr0 = new THREE.Vector3(), fo0 = new THREE.Vector3(), pv = new THREE.Vector3(), sp = new THREE.Vector3(), carto = {};
  const stato = () => {
    tiles.group.updateMatrixWorld();
    centroTerra.set(0, 0, 0).applyMatrix4(tiles.group.matrixWorld);
    su0.copy(camera.position).sub(centroTerra).normalize();
    camera.getWorldDirection(f0);
    fo0.copy(f0).addScaledVector(su0, -f0.dot(su0));
    if (fo0.lengthSq() < 1e-6) fo0.set(1, 0, 0).addScaledVector(su0, -su0.x);
    fo0.normalize();
    dr0.crossVectors(fo0, su0).normalize();
    sp.copy(camera.position).applyMatrix4(new THREE.Matrix4().copy(tiles.group.matrixWorld).invert());
    ellissoide.getPositionToCartographic(sp, carto);
    const h = Math.max(20, carto.height);
    pv.copy(camera.position).addScaledVector(f0, Math.min(30000, h / Math.max(0.15, -f0.dot(su0))));
    return h;
  };
  const ruotaIntorno = (asse, angolo) => {
    q.setFromAxisAngle(asse, angolo);
    camera.position.sub(pv).applyQuaternion(q).add(pv);
    camera.quaternion.premultiply(q);
  };
  const AZIONI = {
    avanti: h => camera.position.addScaledVector(fo0, h * 0.04),
    indietro: h => camera.position.addScaledVector(fo0, -h * 0.04),
    sinistra: h => camera.position.addScaledVector(dr0, -h * 0.04),
    destra: h => camera.position.addScaledVector(dr0, h * 0.04),
    ruotaSx: () => ruotaIntorno(su0, 0.02),
    ruotaDx: () => ruotaIntorno(su0, -0.02),
    inclinaSu: () => { // sale verso la vista dall'alto
      const pos = camera.position.clone(), qt = camera.quaternion.clone();
      ruotaIntorno(dr0, 0.015);
      camera.getWorldDirection(f0);
      if (f0.dot(su0) > -0.2) { camera.position.copy(pos); camera.quaternion.copy(qt); }
    },
    inclinaGiu: () => { // si abbassa verso l'orizzonte
      const pos = camera.position.clone(), qt = camera.quaternion.clone();
      ruotaIntorno(dr0, -0.015);
      camera.getWorldDirection(f0);
      if (f0.dot(su0) < -0.98) { camera.position.copy(pos); camera.quaternion.copy(qt); }
    },
    zoomPiu: h => { if (h > 25) camera.position.addScaledVector(f0, h * 0.04); },
    zoomMeno: h => { if (h < 40000) camera.position.addScaledVector(f0, -h * 0.04); },
  };
  const pannello = el('div', 'trasporto-foto-comandi');
  Object.assign(pannello.style, { position: 'absolute', left: '12px', bottom: '40px', zIndex: '2', display: 'grid', gridTemplateColumns: 'repeat(4, 34px)', gap: '4px' });
  const GRIGLIA = [['ruotaSx', '↺'], ['avanti', '▲'], ['ruotaDx', '↻'], ['zoomPiu', '+'], ['sinistra', '◀'], ['indietro', '▼'], ['destra', '▶'], ['zoomMeno', '−'], ['inclinaSu', '⤒'], ['inclinaGiu', '⤓']];
  let ripeti = 0;
  const ferma = () => { clearInterval(ripeti); ripeti = 0; };
  for (const [nome, simbolo] of GRIGLIA) {
    const b = el('button', 'trasporto-foto-comando', simbolo);
    b.type = 'button';
    b.title = b.ariaLabel = tr(`foto.${nome}`);
    Object.assign(b.style, { height: '34px', cursor: 'pointer', font: '16px sans-serif', padding: '0', touchAction: 'none' });
    const passo = () => { const h = stato(); AZIONI[nome](h); camera.updateMatrixWorld(); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); ferma(); passo(); ripeti = setInterval(passo, 50); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, ferma);
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); passo(); } });
    pannello.append(b);
  }
  const aiuto = el('div', 'trasporto-foto-aiuto', tr('foto.aiuto'));
  Object.assign(aiuto.style, { gridColumn: '1 / -1', font: '11px sans-serif', color: '#fff', textShadow: '0 0 3px #000', maxWidth: '230px' });
  pannello.append(aiuto);
  velo.append(pannello);

  scena.add(new THREE.AmbientLight(0xffffff, 1.6));
  const sole = new THREE.DirectionalLight(0xffffff, 1.4);
  sole.position.set(-300, 500, 200);
  scena.add(sole);

  // Mezzi: una InstancedMesh per tipo, figlia del gruppo dei tile (stesso riferimento ECEF). Il suo punto zero sta sul centro della vista:
  // le istanze sono relative a quel punto, perché a 6,4 milioni di metri dal centro della Terra un float32 sbaglia di mezzo metro.
  const ellissoide = tiles.ellipsoid;
  const origine = ellissoide.getCartographicToPosition(lat0, lon0, 0, new THREE.Vector3());
  const mesh = {}, fantasmi = {};
  for (const tipo of Object.keys(DIMENSIONI)) {
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); // la base poggia sulla strada
    const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial(), CAPIENZA);
    m.frustumCulled = false;
    m.raycast = () => {}; // i controlli puntano il mouse sui tile: i mezzi non devono farsi «afferrare»
    m.count = 0;
    m.position.copy(origine);
    tiles.group.add(m);
    mesh[tipo] = m;
    // Passata «fantasma»: stesse istanze, disegnate solo dove un edificio le copre, semitrasparenti. Nelle vie di Palermo, strette e con
    // palazzi alti, da una vista obliqua la strada è nascosta e senza questa passata i mezzi non si vedrebbero mai.
    const f = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthFunc: THREE.GreaterDepth, depthWrite: false }), CAPIENZA);
    f.instanceMatrix = m.instanceMatrix;
    f.frustumCulled = false;
    f.raycast = () => {};
    f.count = 0;
    f.renderOrder = 5;
    f.position.copy(origine);
    tiles.group.add(f);
    fantasmi[tipo] = f;
  }
  const E = new THREE.Vector3(), N = new THREE.Vector3(), U = new THREE.Vector3(), P = new THREE.Vector3(), Pw = new THREE.Vector3();
  const avanti = new THREE.Vector3(), su = new THREE.Vector3(), destra = new THREE.Vector3(), colore = new THREE.Color(), mat = new THREE.Matrix4();

  // Edifici della mappa: volumi semitrasparenti con i colori dei layer attivi (come nel 3D della mappa) e, al clic, l'edificio scelto in giallo con la sua scheda.
  // I poligoni vengono dai tile già caricati dalla mappa (zoom 12 o più): fuori da quell'area non ce ne sono.
  const sovrapposti = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  sovrapposti.frustumCulled = false;
  sovrapposti.raycast = () => {};
  sovrapposti.renderOrder = 3;
  sovrapposti.position.copy(origine);
  tiles.group.add(sovrapposti);
  let edificiMappa = [];
  try { edificiMappa = anelliEdifici(mappa.querySourceFeatures('edificato', { sourceLayer: 'edificato' })); } catch { /* senza sorgente non c'è nulla da sovrapporre */ }
  let scelto = null, versioneVista = -1, daMisurare = [], ultimaMisura = 0;
  const quotaTerreno = (lng, lat) => (mappa.queryTerrainElevation?.({ lng, lat }) ?? 0) + OFFSET_GEOIDE_M;
  const ricostruisciEdifici = () => {
    versioneVista = versioneColori3d();
    const colori = coloriAttiviEdifici3d();
    const voci = [];
    daMisurare = [];
    for (const e of edificiMappa) {
      const colore = e === scelto ? '#ffd400' : colori.get(e.id);
      if (!colore) continue;
      voci.push({ ...e, colore });
      daMisurare.push(e);
    }
    sovrapposti.geometry.dispose();
    sovrapposti.geometry = geometriaEdifici(THREE, voci, { ellissoide, origine, quotaTerreno });
  };
  // Quota del tetto sulla mesh (raggio verticale su alcuni punti del contorno, mediana): se i tile non ci sono ancora, si riprova (tetto = undefined → NaN → di nuovo).
  const QUOTA_PARTENZA_M = 400, VALIDITA_TETTO_MS = 6000;
  const quotaMesh = (lng, lat) => {
    const la = lat * Math.PI / 180, lo = lng * Math.PI / 180;
    ellissoide.getEastNorthUpAxes(la, lo, E, N, U, P);
    ellissoide.getCartographicToPosition(la, lo, QUOTA_PARTENZA_M, orig).applyMatrix4(tiles.group.matrixWorld);
    dir.copy(U).transformDirection(tiles.group.matrixWorld).negate();
    raggio.set(orig, dir);
    const colpo = raggio.intersectObject(tiles.group, true).find(h => h.object.isMesh && !h.object.isInstancedMesh);
    const q = colpo ? QUOTA_PARTENZA_M - colpo.distance : NaN;
    return q > OFFSET_GEOIDE_M - 60 && q < QUOTA_PARTENZA_M ? q : NaN; // fuori da questo intervallo non è un tetto (tile non ancora carichi: il raggio arriva alla sfera grossolana)
  };
  const misuraTetti = ora => {
    if (!daMisurare.length || ora - ultimaMisura < 400) return;
    ultimaMisura = ora;
    // i tile si affinano: una quota presa con quelli grossolani è sbagliata, quindi si rimisura ogni VALIDITA_TETTO_MS (prima i più vecchi)
    const scaduti = daMisurare.filter(e => ora - (e.quando ?? -1e9) > VALIDITA_TETTO_MS).sort((a, b) => (a.quando ?? -1e9) - (b.quando ?? -1e9));
    if (!scaduti.length) return;
    tiles.group.updateMatrixWorld();
    let cambiato = false;
    for (const e of scaduti.slice(0, 20)) {
      const q = quantileFinito(puntiCampione(e.anelli[0]).map(([lng, lat]) => quotaMesh(lng, lat)), 0.75); // quantile alto: il tetto, non il cortile
      e.quando = ora;
      if (Number.isFinite(q) && !(Math.abs(q - e.tetto) <= 0.5)) { e.tetto = q; cambiato = true; }
    }
    if (cambiato) versioneVista = -1; // ridisegna con le quote nuove
  };
  const scheda = el('div', 'trasporto-foto-edificio');
  scheda.setAttribute('role', 'status');
  Object.assign(scheda.style, { position: 'absolute', left: '50%', bottom: '12px', transform: 'translateX(-50%)', zIndex: '2', padding: '6px 12px', background: 'rgba(0,0,0,.65)', color: '#fff', font: '13px sans-serif', borderRadius: '6px', display: 'none' });
  velo.append(scheda);
  const ndc = new THREE.Vector2(), inversa = new THREE.Matrix4(), ps = new THREE.Vector3(), cart = {};
  let giu = null;
  renderer.domElement.addEventListener('pointerdown', e => { giu = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!giu || Math.hypot(e.clientX - giu[0], e.clientY - giu[1]) > 4) return; // un trascinamento muove la camera, non sceglie
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    camera.updateMatrixWorld();
    raggio.setFromCamera(ndc, camera);
    const colpo = raggio.intersectObject(tiles.group, true).find(h => h.object.isMesh && !h.object.isInstancedMesh && h.object !== sovrapposti);
    scelto = null;
    if (colpo) {
      tiles.group.updateMatrixWorld();
      ps.copy(colpo.point).applyMatrix4(inversa.copy(tiles.group.matrixWorld).invert());
      ellissoide.getPositionToCartographic(ps, cart);
      scelto = edificioInPunto(edificiMappa, cart.lon * 180 / Math.PI, cart.lat * 180 / Math.PI);
    }
    if (scelto) {
      const p = scelto.props;
      const righe = [`${tr('foto.edificio')}: ${altezzaEdificio(p).toFixed(1)} m`];
      if (p.pop_stim != null) righe.push(`${tr('foto.residenti')}: ${Math.round(p.pop_stim)}`);
      scheda.textContent = righe.join(' · ');
      scheda.style.display = '';
    } else scheda.style.display = 'none';
    ricostruisciEdifici();
  });

  // Etichette con il numero della linea (come nella mappa 2D): elementi HTML proiettati sullo schermo a ogni fotogramma,
  // quindi sempre della stessa dimensione. Una per mezzo, riusate. Posizione nel mondo conservata in `punti`.
  const strato = el('div', 'trasporto-foto-etichette');
  Object.assign(strato.style, { position: 'absolute', inset: '0', overflow: 'hidden', pointerEvents: 'none', zIndex: '1' });
  velo.insertBefore(strato, chiudiBtn);
  const punti = [], badge = [];
  const proiezione = new THREE.Vector3();
  const aggiornaEtichette = () => {
    const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
    punti.forEach((pt, i) => {
      if (!badge[i]) {
        badge[i] = el('span', 'trasporto-foto-linea');
        Object.assign(badge[i].style, { position: 'absolute', left: '0', top: '0', padding: '1px 5px', border: '1.5px solid #fff', borderRadius: '5px', font: 'bold 12px sans-serif', whiteSpace: 'nowrap', willChange: 'transform' });
        strato.append(badge[i]);
      }
      proiezione.copy(pt.mondo).project(camera);
      const b = badge[i];
      if (proiezione.z > 1 || proiezione.z < -1 || Math.abs(proiezione.x) > 1.05 || Math.abs(proiezione.y) > 1.05) { b.style.display = 'none'; return; }
      b.style.display = '';
      if (b.dataset.k !== pt.chiave) {
        b.dataset.k = pt.chiave;
        b.textContent = pt.testo;
        b.style.background = pt.colore;
        b.style.color = colorePerTesto(pt.colore);
      }
      b.style.transform = `translate(${((proiezione.x + 1) / 2 * w).toFixed(1)}px, ${((1 - proiezione.y) / 2 * h).toFixed(1)}px) translate(-50%, -130%)`;
    });
    for (let i = punti.length; i < badge.length; i++) badge[i].style.display = 'none';
  };

  // Ogni fotogramma: la dimensione dipende dalla distanza della camera (scala reale da vicino, ingrandita da lontano).
  const disponi = lista => {
    for (const m of Object.values(mesh)) m.count = 0;
    let k = 0;
    for (const v of lista) {
      const m = mesh[DIMENSIONI[v.tipo] ? v.tipo : 'bus'];
      if (m.count >= CAPIENZA) continue;
      const lat = v.lat * Math.PI / 180, lon = v.lng * Math.PI / 180, b = v.bearing * Math.PI / 180;
      ellissoide.getEastNorthUpAxes(lat, lon, E, N, U, P);
      ellissoide.getCartographicToPosition(lat, lon, v.quotaM, P);
      P.sub(origine);
      Pw.copy(P).add(origine).applyMatrix4(tiles.group.matrixWorld); // posizione nel mondo, per la distanza dalla camera
      const distanzaCamera = camera.position.distanceTo(Pw);
      if (distanzaCamera > DISTANZA_MAX_M) continue; // oltre, i tile non ci sono più e il mezzo sembrerebbe sospeso nel nero
      const f = fattoreVista(distanzaCamera);
      const [lun, lar, alt] = dimensioniMezzo(v.tipo, f);
      avanti.copy(N).multiplyScalar(Math.cos(b)).addScaledVector(E, Math.sin(b)); // direzione di marcia sul piano orizzontale
      su.copy(U).multiplyScalar(Math.cos(v.inclinazione)).addScaledVector(avanti, -Math.sin(v.inclinazione));
      avanti.multiplyScalar(Math.cos(v.inclinazione)).addScaledVector(U, Math.sin(v.inclinazione));
      destra.crossVectors(su, avanti);
      mat.makeBasis(destra.multiplyScalar(lar), su.multiplyScalar(alt), avanti.multiplyScalar(lun));
      mat.setPosition(P);
      m.setMatrixAt(m.count, mat);
      m.setColorAt(m.count, colore.set(v.colore));
      m.count++;
      const testo = testoEtichetta(v);
      if (testo && !v.interrato) {
        if (!punti[k]) punti[k] = { mondo: new THREE.Vector3() };
        const pt = punti[k++];
        pt.mondo.copy(P).addScaledVector(U, alt + 3).add(origine).applyMatrix4(tiles.group.matrixWorld);
        Object.assign(pt, { testo, colore: v.colore, chiave: testo + v.colore });
      }
    }
    punti.length = k;
    for (const [tipo, m] of Object.entries(mesh)) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      const f = fantasmi[tipo];
      f.count = m.count;
      if (m.instanceColor && !f.instanceColor) f.instanceColor = m.instanceColor; // si crea alla prima setColorAt
    }
  };

  // Quota dalla mesh: lungo ogni tracciato si campiona la strada (raggio verticale sui tile, uno ogni PASSO_CAMPIONI_M) e il mezzo prende
  // l'altezza dei campioni vicini (mediana + interpolazione). I campioni si fanno solo dove i tile sono caricati, entro RAGGIO_AGGANCIO_M dalla
  // camera e con un tetto di raggi per ricalcolo; si rinfrescano ogni VALIDITA_CAMPIONI_MS perché i tile si affinano. Senza campioni vale il profilo.
  const raggio = new THREE.Raycaster();
  const orig = new THREE.Vector3(), dir = new THREE.Vector3(), vicini = [];
  const campioni = new Map(); // chiave rotta → { q: Float32Array (NaN = non misurato), t: Float64Array (quando si è provato) }
  const campiona = (profilo, c, k, ora) => {
    c.t[k] = ora;
    const d = Math.min(k * PASSO_CAMPIONI_M, profilo.cum[profilo.cum.length - 1]);
    const [lng, lat] = puntoSuTracciato(profilo.coord, profilo.cum, d);
    if ((profilo.gallerie ?? []).some(g => d >= g.da && d <= g.a)) return; // sottoterra non c'è una superficie da seguire
    const atteso = quotaAllaDistanza(profilo.cum, profilo.quote, d) + OFFSET_GEOIDE_M;
    const sulPonte = (profilo.ponti ?? []).some(g => d >= g.da && d <= g.a);
    const la = lat * Math.PI / 180, lo = lng * Math.PI / 180;
    ellissoide.getEastNorthUpAxes(la, lo, E, N, U, P);
    ellissoide.getCartographicToPosition(la, lo, atteso + ALTEZZA_RAGGIO_M, orig).applyMatrix4(tiles.group.matrixWorld);
    dir.copy(U).transformDirection(tiles.group.matrixWorld).negate();
    raggio.set(orig, dir);
    const quote = raggio.intersectObject(tiles.group, true).filter(h => h.object.isMesh && !h.object.isInstancedMesh).map(h => atteso + ALTEZZA_RAGGIO_M - h.distance);
    c.q[k] = scegliQuota(quote, atteso, sulPonte);
  };
  const agganciaAllaMesh = (lista, profili, ora) => {
    tiles.group.updateMatrixWorld();
    vicini.length = 0;
    for (const v of lista) {
      if (v.interrato) continue;
      ellissoide.getCartographicToPosition(v.lat * Math.PI / 180, v.lng * Math.PI / 180, v.quotaM, Pw).applyMatrix4(tiles.group.matrixWorld);
      v.dist = camera.position.distanceTo(Pw);
      if (v.dist < RAGGIO_AGGANCIO_M) vicini.push(v);
    }
    vicini.sort((a, b) => a.dist - b.dist);
    let budget = MAX_RAGGI;
    for (const v of vicini) {
      const chiave = `${v.rotta}|${v.direzione}`, profilo = profili.get(chiave);
      if (!profilo?.coord) continue;
      let c = campioni.get(chiave);
      if (!c) {
        const n = Math.ceil(profilo.cum[profilo.cum.length - 1] / PASSO_CAMPIONI_M) + 1;
        c = { q: new Float32Array(n).fill(NaN), t: new Float64Array(n).fill(-1e12) };
        campioni.set(chiave, c);
      }
      const k0 = Math.floor(v.lungo / PASSO_CAMPIONI_M);
      for (let k = Math.max(0, k0 - 1); k <= Math.min(c.q.length - 1, k0 + 2) && budget > 0; k++) {
        if (ora - c.t[k] > VALIDITA_CAMPIONI_MS) { campiona(profilo, c, k, ora); budget--; }
      }
      v.quotaM = quotaDaCampioni(c.q, v.lungo, PASSO_CAMPIONI_M, v.quotaM);
    }
  };

  let scenaCorrente = [];
  let ultimoTasto = 0, ultimoCalcolo = 0, ultimoCredito = 0, raf = 0, chiuso = false;
  const ciclo = ora => {
    if (chiuso) return;
  raf = requestAnimationFrame(ciclo);
    if (document.hidden) return;
    if (ora - ultimoCalcolo > INTERVALLO_MEZZI_MS) {
      ultimoCalcolo = ora;
      scenaCorrente = mezziInScena(leggiMezzi(), leggiProfili(), OFFSET_GEOIDE_M);
      agganciaAllaMesh(scenaCorrente, leggiProfili(), ora);
    }
    misuraTetti(ora);
    if (versioneVista !== versioneColori3d()) ricostruisciEdifici();
    if (ora - ultimoCredito > 1000) {
      ultimoCredito = ora;
      credito.textContent = [tr('foto.attribuzione'), ...tiles.getAttributions().map(a => a.value).filter(Boolean)].join(' · ');
    }
    if ((premuti.size && ora - ultimoTasto > 33) || toccati.size) {
      ultimoTasto = ora;
      const h = stato();
      for (const a of new Set([...premuti, ...toccati])) AZIONI[a](h);
      toccati.clear();
    }
    controlli.update();
    camera.updateMatrixWorld();
    disponi(scenaCorrente);
    aggiornaEtichette();
    tiles.setCamera(camera);
    tiles.update();
    renderer.render(scena, camera);
  };
  raf = requestAnimationFrame(ciclo);

  const chiudi = () => {
    if (chiuso) return;
    chiuso = true;
    ferma();
    cancelAnimationFrame(raf);
    removeEventListener('resize', adatta);
    removeEventListener('keydown', suTasto);
    removeEventListener('keyup', suTastoRilasciato);
    controlli.dispose();
    tiles.dispose();
    sovrapposti.geometry.dispose();
    sovrapposti.material.dispose();
    for (const m of Object.values(mesh)) { m.geometry.dispose(); m.material.dispose(); m.dispose(); }
    for (const f of Object.values(fantasmi)) { f.material.dispose(); f.dispose(); }
    draco.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    velo.remove();
    aChiusura?.();
  };
  // Tastiera: frecce o WASD per spostarsi, Q/E per ruotare, +/− per lo zoom, PagSu/PagGiù per inclinare, Esc per chiudere.
  const TASTI = { ArrowUp: 'avanti', w: 'avanti', ArrowDown: 'indietro', s: 'indietro', ArrowLeft: 'sinistra', a: 'sinistra', ArrowRight: 'destra', d: 'destra',
    q: 'ruotaSx', e: 'ruotaDx', '+': 'zoomPiu', '=': 'zoomPiu', '-': 'zoomMeno', _: 'zoomMeno', PageUp: 'inclinaSu', PageDown: 'inclinaGiu' };
  const premuti = new Set(), toccati = new Set(); // toccati: anche un tocco più breve di un fotogramma sposta di un passo
  const suTasto = e => {
    if (e.key === 'Escape') return chiudi();
    const azione = TASTI[e.key] ?? TASTI[e.key.toLowerCase()];
    if (!azione || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    premuti.add(azione);
    toccati.add(azione);
  };
  const suTastoRilasciato = e => { const a = TASTI[e.key] ?? TASTI[e.key.toLowerCase()]; if (a) premuti.delete(a); };
  addEventListener('keydown', suTasto);
  addEventListener('keyup', suTastoRilasciato);
  addEventListener('blur', () => premuti.clear());
  chiudiBtn.addEventListener('click', chiudi);
  chiudiBtn.focus();
  return { chiudi };
}
