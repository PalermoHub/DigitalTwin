// Piano «Città reale» dello Spaccato (prototipo): i Google Photorealistic 3D Tiles (via Cesium ion) ritagliati sul cerchio,
// nelle coordinate della pila (metri dal centro: x est, y alto, z sud).
import { TOKEN_ION, ASSET_GOOGLE, OFFSET_GEOIDE_M } from '../layers/trasporto-fotorealistico-config.js';
import { verificaToken } from '../layers/trasporto-fotorealistico.js';
import { quantileFinito } from '../layers/trasporto-fotorealistico-edifici.js';

const LATO_LOD = 1024; // px virtuali del cerchio visto dall'alto: decide il dettaglio (e quindi la quota consumata)
const QUOTE = [-30, 1100]; // m sul mare possibili a Palermo: il resto sono tile grossolani del globo, da ignorare

export function creaCittaReale({ THREE, centro, raggio, maschera, ridisegna, suStato }) {
  const gruppo = new THREE.Group(), alzo = new THREE.Group(); // `alzo` porta la strada all'altezza del disco
  gruppo.add(alzo);
  // camera sempre più in alto delle colline, con il campo stretto quanto il cerchio: il dettaglio dipende solo dal raggio
  const distanza = Math.max(1500, raggio * 6);
  const camLod = new THREE.PerspectiveCamera(2 * Math.atan(1.05 * raggio / distanza) * 180 / Math.PI, 1, 10, distanza + 1500);
  camLod.rotation.x = -Math.PI / 2;
  const raycaster = new THREE.Raycaster(), giu = new THREE.Vector3(0, -1, 0), origine = new THREE.Vector3();
  let tiles = null, draco = null, avviato = false, chiuso = false, misurato = 0, attivita = 0, partito = 0;

  // scarta ciò che esce dall'area: qui contano le coordinate del mondo, ogni tile ha le sue
  const ritaglia = m => {
    m.onBeforeCompile = s => {
      s.uniforms.uRaggio = { value: raggio };
      s.uniforms.uMaschera = { value: maschera };
      s.vertexShader = `varying vec2 vMondo;\n${s.vertexShader}`
        .replace('#include <project_vertex>', 'vMondo = (modelMatrix * vec4(transformed, 1.0)).xz;\n#include <project_vertex>');
      s.fragmentShader = `uniform float uRaggio;\nuniform sampler2D uMaschera;\nvarying vec2 vMondo;\n${s.fragmentShader}`
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (max(abs(vMondo.x), abs(vMondo.y)) > uRaggio || texture2D(uMaschera, vec2(vMondo.x, -vMondo.y) / (2.0 * uRaggio) + 0.5).r < 0.5) discard;');
    };
    m.needsUpdate = true;
  };

  async function avvia() {
    // il suo messaggio è già tradotto e dice il perché (chiave rifiutata, quota esaurita, rete)
    await verificaToken().catch(e => { throw Object.assign(e, { perUtente: true }); });
    const L = await import('../vendor/3d-tiles-renderer.module.min.js');
    if (chiuso) return;
    tiles = new L.TilesRenderer();
    tiles.registerPlugin(new L.CesiumIonAuthPlugin({ apiToken: TOKEN_ION, assetId: ASSET_GOOGLE, autoRefreshToken: true }));
    draco = new L.DRACOLoader();
    draco.setDecoderPath(new URL('../vendor/draco/', import.meta.url).href);
    const gltf = new L.GLTFLoader(tiles.manager);
    gltf.setDRACOLoader(draco);
    tiles.manager.addHandler(/\.(gltf|glb)$/g, gltf);
    tiles.errorTarget = 12;
    tiles.addEventListener('load-model', e => { e.scene?.traverse(o => { if (o.material) ritaglia(o.material); }); attivita = performance.now(); ridisegna(); });
    tiles.addEventListener('load-tile-set', () => { attivita = performance.now(); ridisegna(); });
    tiles.addEventListener('load-error', () => suStato('foto.errRete'));
    // ECEF → pila: terna est, alto, sud sul centro del cerchio
    const lat = centro.lat * Math.PI / 180, lon = centro.lng * Math.PI / 180;
    const E = new THREE.Vector3(), N = new THREE.Vector3(), U = new THREE.Vector3(), P = new THREE.Vector3();
    tiles.ellipsoid.getEastNorthUpAxes(lat, lon, E, N, U, P);
    tiles.ellipsoid.getCartographicToPosition(lat, lon, OFFSET_GEOIDE_M, P);
    const riga = (a, k) => [k * a.x, k * a.y, k * a.z, -k * a.dot(P)];
    tiles.group.matrixAutoUpdate = false;
    tiles.group.matrix.set(...riga(E, 1), ...riga(U, 1), ...riga(N, -1), 0, 0, 0, 1);
    tiles.group.matrixWorldNeedsUpdate = true;
    alzo.add(tiles.group);
    tiles.setCamera(camLod);
    tiles.setResolution(camLod, LATO_LOD, LATO_LOD);
    ridisegna();
  }

  // la quota della strada si legge dalla mesh: raggi verticali su una griglia e un quantile basso (non i tetti)
  function misuraQuota() {
    const quote = [];
    for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) {
      raycaster.set(origine.set(i * raggio / 3, gruppo.position.y + 1000, k * raggio / 3), giu);
      const h = raycaster.intersectObject(tiles.group, true)[0];
      if (!h) continue;
      const q = h.point.y - gruppo.position.y - alzo.position.y;
      if (q > QUOTE[0] && q < QUOTE[1]) quote.push(q);
    }
    if (quote.length < 5) return;
    const nuova = -quantileFinito(quote, 0.15);
    if (Math.abs(nuova - alzo.position.y) > 0.5) { alzo.position.y = nuova; ridisegna(); }
  }

  return {
    gruppo,
    // chiamata prima di ogni disegno, solo a piano acceso
    aggiorna() {
      if (!avviato) {
        avviato = true;
        suStato('spaccato.realeCarico');
        avvia().catch(e => { console.warn(e); suStato(e.perUtente ? e.message : 'foto.errRete'); });
      }
      if (!tiles) return;
      camLod.position.set(0, gruppo.position.y + distanza, 0);
      camLod.updateMatrixWorld(true);
      gruppo.updateMatrixWorld(true);
      tiles.update();
      const { downloading = 0, parsing = 0 } = tiles.stats ?? {};
      const ora = performance.now();
      if (ora - misurato > 500) { misurato = ora; misuraQuota(); }
      // tra un livello di dettaglio e il successivo c'è un attimo senza scaricamenti: fermandosi subito la città resta a metà
      partito ||= ora;
      // finché non si vede nulla si insiste (al massimo un minuto): il renderer avanza solo se chiamato
      if (downloading + parsing > 0 || (!tiles.visibleTiles.size && ora - partito < 60000)) attivita = ora;
      if (ora - attivita < 4000) ridisegna();
      if (!downloading && !parsing && tiles.visibleTiles.size) suStato(null);
    },
    crediti: () => (tiles?.getAttributions() ?? []).map(a => a.value).filter(v => typeof v === 'string' && v && v !== 'Google'),
    distruggi() {
      chiuso = true;
      tiles?.group.removeFromParent();
      tiles?.dispose();
      draco?.dispose();
    },
  };
}
