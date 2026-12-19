// Pila 3D dello Spaccato: un disco per strato (la sua immagine) e, sopra, una mesh per elemento, accesa solo quando
// è puntata o scelta. Coordinate in metri dal centro del cerchio: x est, z sud, y la pila.
import { daMetri, suTaglio, nastro } from './modello.js';
import { creaCittaReale } from './reale.js';
import { t } from '../core/i18n.js';

const EVIDENZA = 0xe6007e;

export async function creaScena(contenitore, { centro, raggio, piani, suClic, suPunta }) {
  const THREE = await import('../vendor/three.module.min.js');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  contenitore.append(renderer.domElement);
  const scena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, raggio / 100, raggio * 100);
  // con tanti dischi il passo si stringe, così la pila resta nello schermo
  const passo = raggio * Math.min(0.45, 2 / Math.max(1, piani.length - 1));

  // scarta tutto ciò che esce dal cerchio: niente ritaglio geometrico delle feature
  const ritaglia = m => {
    m.onBeforeCompile = s => {
      s.uniforms.uRaggio = { value: raggio };
      s.vertexShader = `varying vec2 vPianta;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPianta = transformed.xz;');
      s.fragmentShader = `uniform float uRaggio;\nvarying vec2 vPianta;\n${s.fragmentShader}`
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (length(vPianta) > uRaggio) discard;');
    };
    return m;
  };
  const tinta = (opacita, colore = EVIDENZA) => ritaglia(new THREE.MeshBasicMaterial({ color: colore, transparent: true, opacity: opacita, side: THREE.DoubleSide, depthWrite: false }));
  const linea = (colore, opacita) => ritaglia(new THREE.LineBasicMaterial({ color: colore, transparent: true, opacity: opacita, depthWrite: false }));
  // i frammenti dei tile si sovrappongono nel margine: con LessDepth ogni pixel si tinge una volta sola
  const piena = m => Object.assign(m, { depthWrite: true, depthFunc: THREE.LessDepth, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const materiali = { sopra: piena(tinta(0.3)), scelto: piena(tinta(0.38)), bordi: linea(0xffffff, 0.8), contorno: tinta(1) };

  const forme = parti => parti.map(p => {
      const [fuori, ...buchi] = p.coordinate.map(a => a.map(([x, y]) => new THREE.Vector2(x, y)));
      const forma = new THREE.Shape(fuori);
      forma.holes = buchi.map(b => new THREE.Path(b));
      return forma;
    });
  const geometriaPoligoni = parti => new THREE.ShapeGeometry(forme(parti)).rotateX(-Math.PI / 2);
  const geometriaVolume = e => new THREE.ExtrudeGeometry(forme(e.parti), { depth: Math.max(0.1, e.volume.altezza - e.volume.base), bevelEnabled: false })
    .rotateX(-Math.PI / 2).translate(0, e.volume.base, 0);

  // Tutti i volumi di un piano in una mesh sola. Niente luci: il tetto ha il colore esatto della mappa, le pareti lo stesso
  // colore scurito secondo il verso, così il volume si legge.
  function volumi(elementi) {
    const posizioni = [], colori = [], c = new THREE.Color();
    for (const e of elementi) {
      const g = geometriaVolume(e);
      const p = g.getAttribute('position'), n = g.getAttribute('normal');
      c.setStyle(e.volume.colore);
      for (let i = 0; i < p.count; i++) {
        const ombra = Math.abs(n.getY(i)) > 0.5 ? 1 : 0.45 + 0.15 * Math.abs(n.getX(i));
        posizioni.push(p.getX(i), p.getY(i), p.getZ(i));
        colori.push(c.r * ombra, c.g * ombra, c.b * ombra);
      }
      g.dispose();
    }
    const geometria = new THREE.BufferGeometry()
      .setAttribute('position', new THREE.Float32BufferAttribute(posizioni, 3))
      .setAttribute('color', new THREE.Float32BufferAttribute(colori, 3));
    return new THREE.Mesh(geometria, ritaglia(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: elementi[0].volume.opacita })));
  }
  // tratti dei bordi (poligoni) o delle linee
  const tratti = parti => parti.flatMap(p => (p.tipo === 'punto' ? [] : p.tipo === 'linea' ? [p.coordinate] : p.coordinate)
    .flatMap(a => a.slice(1).flatMap((b, i) => (p.tipo === 'poligono' && suTaglio(a[i], b) ? [] : [[a[i], b]]))));
  const segmenti = parti => tratti(parti).flatMap(([a, b]) => [a[0], 0, -a[1], b[0], 0, -b[1]]);
  const geometriaSegmenti = v => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  // come sopra, ma con uno spessore (in metri) che si vede
  const striscia = (parti, largo, materiale) => new THREE.Mesh(geometriaSegmenti(nastro(tratti(parti), raggio * largo)), materiale);

  function oggettoElemento(e) {
    const tipo = e.parti[0].tipo;
    let o;
    if (tipo === 'poligono') o = new THREE.Mesh(e.volume ? geometriaVolume(e) : geometriaPoligoni(e.parti), materiali.sopra);
    else if (tipo === 'linea') o = striscia(e.parti, 0.012, materiali.sopra);
    else {
      const [x, y] = e.parti[0].coordinate;
      o = new THREE.Mesh(new THREE.CircleGeometry(raggio * 0.012, 16).rotateX(-Math.PI / 2).translate(x, 0, -y), materiali.sopra);
    }
    o.visible = false; // si vede solo puntato o scelto; il raggio di puntamento lo trova lo stesso
    o.userData = { elemento: e, tipo };
    return o;
  }

  // avviso e crediti del piano «Città reale»
  const credito = Object.assign(document.createElement('div'), { className: 'sp-credito', hidden: true });
  contenitore.append(credito);
  let citta = null, avvisoCitta = null;

  const dischi = piani.map((p, i) => {
    const gruppo = new THREE.Group();
    const bordo = new THREE.LineLoop(geometriaSegmenti(Array.from({ length: 128 }, (_, k) => {
      const a = k / 128 * 2 * Math.PI;
      return [Math.cos(a) * raggio, 0, Math.sin(a) * raggio];
    }).flat()), new THREE.LineBasicMaterial({ color: 0x8a93a6 }));
    if (p.reale) { // niente immagine: ci sono i tile 3D, caricati solo quando il piano si accende
      citta = creaCittaReale({ THREE, centro, raggio, ridisegna: () => disegna(), suStato: k => { avvisoCitta = k; } });
      citta.gruppo.add(bordo);
      citta.gruppo.visible = false;
      scena.add(citta.gruppo);
      return { id: p.id, gruppo: citta.gruppo, oggetti: [], alto: true };
    }
    const texture = new THREE.CanvasTexture(p.canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const foto = new THREE.Mesh(new THREE.CircleGeometry(raggio, 128).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    foto.renderOrder = i * 3;
    gruppo.add(foto, bordo);
    const solidi = p.elementi.filter(e => e.volume && e.parti[0].tipo === 'poligono');
    if (solidi.length) {
      const blocco = volumi(solidi);
      blocco.renderOrder = i * 3 + 1;
      // prima la sola profondità: la trasparenza vale per la faccia davanti, come fa MapLibre per l'intero layer
      // (altrimenti ai tagli dei tile si vedrebbero le pareti interne)
      const profondita = new THREE.Mesh(blocco.geometry, ritaglia(new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true })));
      profondita.renderOrder = i * 3 + 0.5;
      gruppo.add(profondita, blocco);
    }
    // i dati dei PMTiles sopra l'immagine: fili sottili, o strisce colorate per gli strati che hanno un colore (vincoli)
    const parti = p.elementi.flatMap(e => e.parti);
    const bordi = p.colore ? striscia(parti, 0.007, ritaglia(new THREE.MeshBasicMaterial({ color: p.colore, transparent: true, side: THREE.DoubleSide, depthWrite: false })))
      : new THREE.LineSegments(geometriaSegmenti(segmenti(parti)), materiali.bordi);
    bordi.renderOrder = i * 3 + 1;
    bordi.visible = !!p.mostraDati;
    gruppo.add(bordi);
    // i più piccoli (in coda all'elenco) un soffio più in alto: vincono sul poligono che li contiene
    const oggetti = p.elementi.map((e, k) => {
      const o = oggettoElemento(e);
      o.position.y = o.userData.base = raggio * 1e-6 * (k + 1);
      o.renderOrder = 1000 + i; // l'evidenza sta sopra le immagini di tutti i dischi
      gruppo.add(o);
      return o;
    });
    scena.add(gruppo);
    return { id: p.id, gruppo, oggetti };
  });

  const vista = { giro: -0.5, alzata: 0.75, distanza: raggio * 5.5, esploso: 1 };
  let attivo = null, puntato = null, scelto = null, contorno = null, disegno = 0;
  const disegna = () => {
    disegno ||= requestAnimationFrame(() => {
      disegno = 0;
      // gli strati nascosti non lasciano buchi: la pila si ricompatta e resta centrata
      let posto = 0;
      // la città è alta: sta un po' più su, per non coprire il disco sotto
      for (const d of dischi) if (d.gruppo.visible) d.gruppo.position.y = (posto++ + (d.alto && posto > 1 ? 0.5 : 0)) * passo * vista.esploso;
      const mezzo = Math.max(0, posto - 1) * passo * vista.esploso / 2;
      camera.position.set(Math.sin(vista.giro) * Math.cos(vista.alzata), Math.sin(vista.alzata), Math.cos(vista.giro) * Math.cos(vista.alzata))
        .multiplyScalar(vista.distanza).setY(mezzo + Math.sin(vista.alzata) * vista.distanza);
      camera.lookAt(0, mezzo, 0);
      const accesa = !!citta?.gruppo.visible;
      if (accesa) citta.aggiorna();
      credito.hidden = !accesa;
      if (accesa) credito.textContent = avvisoCitta ? t(avvisoCitta) : [t('foto.attribuzione'), ...citta.crediti()].join(' · ');
      renderer.render(scena, camera);
    });
  };
  const misura = () => {
    const { clientWidth: w, clientHeight: h } = contenitore;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 55 : 35; // in verticale serve più campo per tenere il disco intero
    camera.updateProjectionMatrix();
    disegna();
  };
  const osservatore = new ResizeObserver(misura);
  osservatore.observe(contenitore);

  const raycaster = new THREE.Raycaster();
  raycaster.params.Line.threshold = raggio * 0.012;
  function colpito(ev) {
    const d = dischi.find(x => x.id === attivo);
    if (!d?.gruppo.visible) return null; // il raycaster di three.js ignora `visible` del gruppo
    const r = renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera({ x: (ev.clientX - r.left) / r.width * 2 - 1, y: 1 - (ev.clientY - r.top) / r.height * 2 }, camera);
    return raycaster.intersectObjects(d.oggetti, false).find(h => Math.hypot(h.point.x, h.point.z) <= raggio) ?? null;
  }
  const mostra = o => { if (o) { o.visible = o === scelto || o === puntato; o.material = o === scelto ? materiali.scelto : materiali.sopra; } };
  function deseleziona() {
    const prima = scelto;
    scelto = null;
    if (contorno) { contorno.removeFromParent(); contorno.geometry.dispose(); contorno = null; }
    if (prima) { prima.position.y = prima.userData.base; mostra(prima); }
    disegna();
  }
  function scegli(o) {
    deseleziona();
    scelto = o;
    o.position.y = passo * 0.18; // l'elemento si stacca dal suo disco
    contorno = striscia(o.userData.elemento.parti, 0.01, materiali.contorno);
    contorno.position.y = o.position.y + (o.userData.elemento.volume?.altezza ?? 0);
    contorno.renderOrder = o.renderOrder + 1; // dopo il disco attivo
    o.parent.add(contorno);
    mostra(o);
    disegna();
  }

  // gesti: trascinare gira, rotella o due dita avvicinano, clic fermo sceglie
  const tela = renderer.domElement;
  const dita = new Map();
  let partenza = null, apertura = 0;
  const distanzaDita = () => { const [a, b] = [...dita.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  const avvicina = k => { vista.distanza = Math.min(raggio * 14, Math.max(raggio * 1.2, vista.distanza * k)); disegna(); };
  tela.addEventListener('pointerdown', ev => {
    tela.setPointerCapture(ev.pointerId);
    dita.set(ev.pointerId, [ev.clientX, ev.clientY]);
    partenza = dita.size === 1 ? [ev.clientX, ev.clientY] : null;
    suPunta(null); // mentre si gira la pila il tooltip si toglie
    if (dita.size === 2) apertura = distanzaDita();
  });
  tela.addEventListener('pointermove', ev => {
    const prima = dita.get(ev.pointerId);
    if (!prima) {
      const h = colpito(ev), o = h?.object ?? null;
      const r = tela.getBoundingClientRect();
      suPunta(o?.userData.elemento ?? null, attivo, h && daMetri([h.point.x, -h.point.z], centro), { x: ev.clientX - r.left, y: ev.clientY - r.top });
      if (o === puntato) return;
      const vecchio = puntato;
      puntato = o;
      mostra(vecchio); mostra(o);
      tela.style.cursor = o ? 'pointer' : 'grab';
      disegna();
      return;
    }
    dita.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (dita.size === 2) { const d = distanzaDita(); if (d) avvicina(apertura / d); apertura = d; return; }
    vista.giro -= (ev.clientX - prima[0]) * 0.006;
    vista.alzata = Math.min(1.5, Math.max(0.12, vista.alzata + (ev.clientY - prima[1]) * 0.005));
    disegna();
  });
  const rilascia = ev => {
    dita.delete(ev.pointerId);
    if (ev.type !== 'pointerup' || !partenza || Math.hypot(ev.clientX - partenza[0], ev.clientY - partenza[1]) > 5) return;
    const h = colpito(ev);
    if (!h) return;
    scegli(h.object);
    suClic(daMetri([h.point.x, -h.point.z], centro), attivo);
  };
  tela.addEventListener('pointerleave', () => suPunta(null));
  tela.addEventListener('pointerup', rilascia);
  tela.addEventListener('pointercancel', rilascia);
  tela.addEventListener('wheel', ev => { ev.preventDefault(); avvicina(Math.exp(ev.deltaY * 0.001)); }, { passive: false });
  misura();

  return {
    attiva(id) {
      deseleziona();
      attivo = id;
      disegna();
    },
    esplodi(k) { vista.esploso = k; disegna(); },
    visibile(id, si) {
      const d = dischi.find(x => x.id === id);
      if (!d) return;
      d.gruppo.visible = si;
      if (!si && d.oggetti.includes(scelto)) deseleziona();
      disegna();
    },
    deseleziona,
    distruggi() {
      cancelAnimationFrame(disegno);
      osservatore.disconnect();
      citta?.distruggi();
      credito.remove();
      scena.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
      for (const m of Object.values(materiali)) m.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      tela.remove();
    },
  };
}
