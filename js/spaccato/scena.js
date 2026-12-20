// Pila 3D dello Spaccato: un disco per strato (la sua immagine) e, sopra, una mesh per elemento, accesa solo quando
// è puntata o scelta. Coordinate in metri dal centro dell'area: x est, z sud, y la pila.
// `raggio` è il semilato del quadrato che contiene l'area, `contorni` gli anelli che ne fanno la forma (la loro unione; senza, un cerchio).
// `inquadratura` è quella della pila precedente, quando si ricostruisce.
import { daMetri, suTaglio, nastro, contornoCerchio, azimutScena, inMetri, spostaBersaglio, ordineDischi, quote, distanzaContorno, corniceEtichette } from './modello.js';
import { dentroAnello } from '../rndt/area.js';
import { creaCittaReale } from './reale.js';
import { creaSpilli } from './spilli.js';
import { t } from '../core/i18n.js';

const EVIDENZA = 0xe6007e;

// gli strati dei confini (js/layers/confini.js)
const TERRITORIO = ['circoscrizioni', 'quartieri', 'upl'];

// gradi al secondo per giro e inclinazione, fattore al secondo per lo zoom, pixel al secondo per lo spostamento
const VEL = { gira: 75, inclina: 50, zoom: 1.4, pila: 520 };
const GRADI = Math.PI / 180;
const VICINO = 10; // pixel dal bordo di un disco entro cui il puntatore lo accende

export async function creaScena(contenitore, { centro, raggio, contorni = [contornoCerchio(raggio)], inquadratura, contesto, piani, suClic, suPunta, suBordo, suGiro, suAttiva, suDisegno }) {
  const THREE = await import('../vendor/three.module.min.js');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  contenitore.append(renderer.domElement);
  const scena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, raggio / 100, raggio * 100);
  // con tanti dischi il passo si stringe, così la pila resta nello schermo
  const passo = raggio * Math.min(0.45, 2 / Math.max(1, piani.length - 1));

  // maschera dell'area sul quadrato [-raggio, raggio]: bianco dentro, nord in alto
  const telaArea = Object.assign(document.createElement('canvas'), { width: 2048, height: 2048 });
  const penna = telaArea.getContext('2d');
  penna.fillRect(0, 0, 2048, 2048);
  penna.fillStyle = '#fff';
  // un riempimento per anello: dove due zone si sovrappongono resta bianco
  for (const anello of contorni) {
    penna.beginPath();
    for (const [x, y] of anello) penna.lineTo((x / raggio + 1) * 1024, (1 - y / raggio) * 1024);
    penna.fill();
  }
  const maschera = new THREE.CanvasTexture(telaArea);

  // scarta tutto ciò che esce dall'area: niente ritaglio geometrico delle feature
  const ritaglia = m => {
    m.onBeforeCompile = s => {
      s.uniforms.uRaggio = { value: raggio };
      s.uniforms.uMaschera = { value: maschera };
      s.vertexShader = `varying vec2 vPianta;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPianta = transformed.xz;');
      s.fragmentShader = `uniform float uRaggio;\nuniform sampler2D uMaschera;\nvarying vec2 vPianta;\n${s.fragmentShader}`
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (max(abs(vPianta.x), abs(vPianta.y)) > uRaggio || texture2D(uMaschera, vec2(vPianta.x, -vPianta.y) / (2.0 * uRaggio) + 0.5).r < 0.5) discard;');
    };
    return m;
  };
  const tinta = (opacita, colore = EVIDENZA) => ritaglia(new THREE.MeshBasicMaterial({ color: colore, transparent: true, opacity: opacita, side: THREE.DoubleSide, depthWrite: false }));
  const linea = (colore, opacita) => ritaglia(new THREE.LineBasicMaterial({ color: colore, transparent: true, opacity: opacita, depthWrite: false }));
  // i frammenti dei tile si sovrappongono nel margine: con LessDepth ogni pixel si tinge una volta sola
  const piena = m => Object.assign(m, { depthWrite: true, depthFunc: THREE.LessDepth, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  // i fili dei dati stanno anche fuori dalle immagini: prendono il colore del testo, leggibile sullo sfondo del tema
  const inchiostro = getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#ffffff';
  const materiali = { sopra: piena(tinta(0.3)), scelto: piena(tinta(0.38)), bordi: linea(inchiostro, 0.8), contorno: tinta(1) };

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

  // Attorno all'area, un quadrato più largo di foto smorzata che sfuma nello sfondo: dice dov'è la zona.
  let fondo = null;
  if (contesto) {
    const [x0, y0] = inMetri(contesto.sudOvest, centro), [x1, y1] = inMetri(contesto.nordEst, centro);
    const lato = 1024;
    const tela = Object.assign(document.createElement('canvas'), { width: lato, height: lato });
    const g = tela.getContext('2d');
    g.filter = 'grayscale(0.8)';
    g.drawImage(contesto.canvas, 0, 0, lato, lato);
    g.filter = 'none';
    const sfuma = g.createRadialGradient(lato / 2, lato / 2, lato * 0.25, lato / 2, lato / 2, lato / 2);
    sfuma.addColorStop(0, 'rgba(0,0,0,0.5)');
    sfuma.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = sfuma;
    g.fillRect(0, 0, lato, lato);
    const mappa = new THREE.CanvasTexture(tela);
    mappa.colorSpace = THREE.SRGBColorSpace;
    fondo = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: mappa, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    fondo.position.set((x0 + x1) / 2, -raggio * 0.002, -(y0 + y1) / 2);
    fondo.renderOrder = -1;
    scena.add(fondo);
  }

  // avviso e crediti del piano «Città reale»
  const credito = Object.assign(document.createElement('div'), { className: 'sp-credito', hidden: true });
  contenitore.append(credito);
  let citta = null, avvisoCitta = null;

  // il bordo acceso: una striscia d'accento (le linee WebGL sono larghe un pixel), senza ritaglio, a cavallo del contorno
  const accento = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#f5a623';
  const materialeAlone = new THREE.MeshBasicMaterial({ color: accento, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, depthTest: false });
  const lati = contorni.flatMap(a => a.map((p, k) => [p, a[(k + 1) % a.length]]));
  const alone = gruppo => {
    const m = new THREE.Mesh(geometriaSegmenti(nastro(lati, raggio * 0.012)), materialeAlone);
    m.renderOrder = 3000;
    m.visible = false;
    gruppo.add(m);
    return m;
  };

  const segnaposti = creaSpilli({ THREE, centro, raggio, contorni, materiale: materiali.bordi });
  const dischi = piani.map((p, i) => {
    const gruppo = new THREE.Group();
    const bordo = new THREE.LineSegments(geometriaSegmenti(contorni.flatMap(a => a.flatMap(([x, y], k) => {
      const [u, v] = a[(k + 1) % a.length];
      return [x, 0, -y, u, 0, -v];
    }))), new THREE.LineBasicMaterial({ color: 0x8a93a6,
      // pieno solo sui dischi dei confini; altrove è una guida che tiene allineati gli strati
      ...(p.strati?.some(id => TERRITORIO.includes(id)) ? {} : { transparent: true, opacity: 0.3, depthWrite: false }) }));
    if (p.reale) { // niente immagine: ci sono i tile 3D, caricati solo quando il piano si accende
      citta = creaCittaReale({ THREE, centro, raggio, maschera, ridisegna: () => disegna(), suStato: k => { avvisoCitta = k; } });
      citta.gruppo.add(bordo);
      citta.gruppo.visible = false;
      scena.add(citta.gruppo);
      return { id: p.id, gruppo: citta.gruppo, oggetti: [], alto: true, alone: alone(citta.gruppo) };
    }
    const texture = new THREE.CanvasTexture(p.canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    // un quadrato intero con l'immagine: la forma la dà la maschera
    const foto = new THREE.Mesh(new THREE.PlaneGeometry(2 * raggio, 2 * raggio).rotateX(-Math.PI / 2),
      ritaglia(new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: false })));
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
      o.position.y = raggio * 1e-6 * (k + 1);
      o.renderOrder = 1000 + i; // l'evidenza sta sopra le immagini di tutti i dischi
      gruppo.add(o);
      return o;
    });
    const spilli = segnaposti.pianta(p.spilli ?? [], gruppo, oggetti, 2000 + i);
    scena.add(gruppo);
    // la foto aerea è il suolo: sta sempre a terra, e i piani appoggiati la raggiungono
    return { id: p.id, aTerra: p.id === 'foto', gruppo, oggetti, spilli, alone: alone(gruppo), confine: !!p.strati?.some(id => TERRITORIO.includes(id)) };
  });

  const vista = { giro: inquadratura?.giro ?? -0.5, alzata: inquadratura?.alzata ?? 0.75, distanza: raggio * (inquadratura?.zoom ?? 5.5), esploso: inquadratura?.esploso ?? 1,
    // il punto guardato, spostato trascinando col destro, con Maiusc o con due dita
    y: 0, x: (inquadratura?.x ?? 0) * raggio, z: (inquadratura?.z ?? 0) * raggio };
  let mezzeriaPila = 0, attivo = null, puntato = null, scelto = null, contorno = null, disegno = 0;
  const disegna = () => {
    disegno ||= requestAnimationFrame(() => {
      disegno = 0;
      // gli strati nascosti non lasciano buchi: la pila si ricompatta e resta centrata
      const accesi = dischi.filter(d => d.gruppo.visible);
      const pila = quote(accesi, passo, vista.esploso);
      accesi.forEach((d, i) => { d.gruppo.position.y = pila.y[i]; });
      mezzeriaPila = pila.mezzeria;
      const mezzo = mezzeriaPila + vista.y; // `y`: la quota del grappolo aperto, rispetto al centro della pila
      camera.position.set(Math.sin(vista.giro) * Math.cos(vista.alzata), Math.sin(vista.alzata), Math.cos(vista.giro) * Math.cos(vista.alzata))
        .multiplyScalar(vista.distanza).setY(mezzo + Math.sin(vista.alzata) * vista.distanza);
      camera.position.x += vista.x;
      camera.position.z += vista.z;
      camera.lookAt(vista.x, mezzo, vista.z);
      const accesa = !!citta?.gruppo.visible;
      if (accesa) citta.aggiorna();
      credito.hidden = !accesa;
      if (accesa) credito.textContent = avvisoCitta ? t(avvisoCitta) : [t('foto.attribuzione'), ...citta.crediti()].join(' · ');
      segnaposti.quota(vista.distanza);
      renderer.render(scena, camera);
      suDisegno?.(ancore());
      suGiro?.(azimutScena(vista.giro));
    });
  };
  // un contorno alla quota di un disco, in pixel della tela; i punti dietro la camera cadono
  const posto = new THREE.Vector3();
  const aSchermo = (anello, y, { width, height }) => anello.flatMap(([x, z]) => {
    posto.set(x, y, -z).project(camera);
    return posto.z > 1 ? [] : [[(posto.x + 1) / 2 * width, (1 - posto.y) / 2 * height]];
  });
  // per le etichette: di ogni disco visibile, dall'alto della pila, i punti del bordo più a sinistra e più a destra
  const ancore = () => {
    const r = renderer.domElement.getBoundingClientRect();
    return [...dischi].reverse().filter(d => d.gruppo.visible).sort((a, b) => b.gruppo.position.y - a.gruppo.position.y).flatMap(d => {
      const punti = contorni.flatMap(a => aSchermo(a, d.gruppo.position.y, r));
      if (!punti.length) return [];
      return [{ id: d.id, sx: punti.reduce((m, p) => (p[0] < m[0] ? p : m)), dx: punti.reduce((m, p) => (p[0] > m[0] ? p : m)) }];
    });
  };
  // spazio preso ai lati dalle etichette: null senza
  let margini = null, schedeOk = true;
  // sposta e stringe l'inquadratura con la proiezione: giro, zoom e puntamento restano quelli
  const incornicia = () => {
    const { clientWidth: w, clientHeight: h } = contenitore;
    // alla distanza di partenza, così lo zoom di chi guarda non viene annullato; 1.15: il lato vicino appare più largo
    const diametro = 1.15 * h / (5.5 * Math.tan(camera.fov * Math.PI / 360));
    const { dx, zoom, ok } = margini ? corniceEtichette({ largo: w, ...margini, diametro }) : { dx: 0, zoom: 1, ok: true };
    schedeOk = ok;
    camera.zoom = zoom;
    if (dx) camera.setViewOffset(w, h, -dx, 0, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    segnaposti.misura(h, camera.fov);
  };
  const misura = () => {
    const { clientWidth: w, clientHeight: h } = contenitore;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 55 : 35; // in verticale serve più campo per tenere il disco intero
    incornicia();
    disegna();
  };
  const osservatore = new ResizeObserver(misura);
  osservatore.observe(contenitore);

  const raycaster = new THREE.Raycaster();
  raycaster.params.Line.threshold = raggio * 0.012;
  function colpito(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera({ x: (ev.clientX - r.left) / r.width * 2 - 1, y: 1 - (ev.clientY - r.top) / r.height * 2 }, camera);
    // prima le icone, che stanno sollevate rispetto al loro punto: valgono quelle di ogni disco acceso
    const visibili = dischi.filter(x => x.gruppo.visible); // il raycaster di three.js ignora `visible` del gruppo
    const icona = raycaster.intersectObjects(visibili.flatMap(x => [...x.spilli ?? []]), false)[0]?.object;
    if (icona) {
      const { punto, oggetto } = icona.userData;
      return { spillo: icona, disco: visibili.find(x => x.spilli?.has(icona)), object: oggetto, point: new THREE.Vector3(punto[0], 0, -punto[1]) };
    }
    // poi l'oggetto, su qualunque disco: le parti vuote di un disco non contano, si scende a quello sotto
    const candidati = visibili.filter(x => x.oggetti.length).map(x => ({ disco: x, y: x.gruppo.position.y, confine: x.confine }));
    for (const { disco } of ordineDischi(candidati, raycaster.ray.origin.y, raycaster.ray.direction.y)) {
      const h = raycaster.intersectObjects(disco.oggetti, false).find(h => contorni.some(a => dentroAnello([h.point.x, -h.point.z], a)));
      if (h) return { ...h, disco };
    }
    return null;
  }
  // il disco il cui bordo passa vicino al puntatore (il più vicino sullo schermo)
  function bordoVicino(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    const punto = [ev.clientX - r.left, ev.clientY - r.top];
    let scelta = null, minima = VICINO;
    for (const d of dischi.filter(x => x.gruppo.visible)) for (const anello of contorni) {
      const sullo = aSchermo(anello, d.gruppo.position.y, r);
      if (!sullo.length) continue;
      const distanza = distanzaContorno(punto, sullo);
      // `<=`: tra piani alla stessa quota vince quello disegnato sopra
      if (distanza < VICINO && distanza <= minima) { scelta = d; minima = distanza; }
    }
    return scelta;
  }
  let acceso = null;
  function accendi(d) {
    if (d === acceso) return;
    if (acceso) acceso.alone.visible = false;
    if (d) d.alone.visible = true;
    acceso = d;
    disegna();
  }
  const mostra = o => { if (o) { o.visible = o === scelto || o === puntato; o.material = o === scelto ? materiali.scelto : materiali.sopra; } };
  function deseleziona() {
    const prima = scelto;
    scelto = null;
    if (contorno) { contorno.removeFromParent(); contorno.geometry.dispose(); contorno = null; }
    if (prima) mostra(prima);
    disegna();
  }
  function scegli(o) {
    deseleziona();
    scelto = o;
    contorno = striscia(o.userData.elemento.parti, 0.01, materiali.contorno);
    contorno.position.y = o.position.y + (o.userData.elemento.volume?.altezza ?? 0);
    contorno.renderOrder = o.renderOrder + 1; // dopo il disco attivo
    o.parent.add(contorno);
    mostra(o);
    disegna();
  }

  // gesti: trascinare gira; col destro, col centrale o con Maiusc/Ctrl sposta; rotella o pinza avvicinano (due dita
  // spostano anche); un clic fermo sceglie
  const tela = renderer.domElement;
  const dita = new Map();
  let partenza = null, apertura = 0, mezzeria = null, sposta = false;
  const distanzaDita = () => { const [a, b] = [...dita.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  const mezzoDita = () => { const [a, b] = [...dita.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  const avvicina = k => { vista.distanza = Math.min(raggio * 14, Math.max(raggio * 0.15, vista.distanza * k)); disegna(); };
  const trasla = (dx, dy) => {
    const mpp = 2 * vista.distanza * Math.tan(camera.fov * Math.PI / 360) / (tela.clientHeight || 1);
    Object.assign(vista, spostaBersaglio(vista, vista.giro, vista.alzata, dx, dy, mpp, raggio * 1.5));
    disegna();
  };
  tela.addEventListener('contextmenu', ev => ev.preventDefault());
  tela.addEventListener('pointerdown', ev => {
    tela.setPointerCapture(ev.pointerId);
    dita.set(ev.pointerId, [ev.clientX, ev.clientY]);
    sposta = ev.button === 1 || ev.button === 2 || ev.shiftKey || ev.ctrlKey;
    partenza = dita.size === 1 && !sposta ? [ev.clientX, ev.clientY] : null;
    suPunta(null); // mentre si gira la pila il tooltip si toglie
    accendi(null);
    if (dita.size === 2) { apertura = distanzaDita(); mezzeria = mezzoDita(); }
  });
  tela.addEventListener('pointermove', ev => {
    const prima = dita.get(ev.pointerId);
    if (!prima) {
      const h = colpito(ev), o = h?.object ?? null;
      const r = tela.getBoundingClientRect();
      const dove = { x: ev.clientX - r.left, y: ev.clientY - r.top };
      // senza un oggetto sotto il puntatore vale il bordo vicino; con l'oggetto si accende il suo disco
      const orlo = h ? null : bordoVicino(ev);
      accendi(h?.disco ?? orlo);
      if (orlo) suBordo?.(orlo.id, orlo.oggetti.length > 0, dove);
      else suPunta(o?.userData.elemento ?? null, h?.disco?.id ?? attivo, h && daMetri([h.point.x, -h.point.z], centro), dove);
      tela.style.cursor = h || orlo?.oggetti.length ? 'pointer' : 'grab';
      if (o === puntato) return;
      const vecchio = puntato;
      puntato = o;
      mostra(vecchio); mostra(o);
      disegna();
      return;
    }
    dita.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (dita.size === 2) {
      const d = distanzaDita(), m = mezzoDita();
      if (d) avvicina(apertura / d);
      trasla(m[0] - mezzeria[0], m[1] - mezzeria[1]);
      apertura = d; mezzeria = m;
      return;
    }
    if (sposta) return trasla(ev.clientX - prima[0], ev.clientY - prima[1]);
    vista.giro -= (ev.clientX - prima[0]) * 0.006;
    vista.alzata = Math.min(1.5, Math.max(0.12, vista.alzata + (ev.clientY - prima[1]) * 0.005));
    disegna();
  });
  const rilascia = ev => {
    dita.delete(ev.pointerId);
    if (ev.type !== 'pointerup' || !partenza || Math.hypot(ev.clientX - partenza[0], ev.clientY - partenza[1]) > 5) return;
    const h = colpito(ev);
    if (!h) { // un clic sul bordo sceglie lo strato
      const orlo = bordoVicino(ev);
      if (orlo?.oggetti.length && orlo.id !== attivo) suAttiva?.(orlo.id);
      return;
    }
    // il clic sceglie anche lo strato; prima dell'oggetto, perché cambiare strato toglie la selezione
    if (h.disco.id !== attivo) suAttiva?.(h.disco.id);
    // un grappolo si apre nei suoi figli, come in mappa avvicinandosi
    if (h.spillo && segnaposti.apri(h.spillo, h.disco)) {
      Object.assign(vista, { x: h.point.x, z: h.point.z, y: h.disco.gruppo.position.y - mezzeriaPila });
      return avvicina(0.5);
    }
    if (h.object) scegli(h.object);
    suClic(daMetri([h.point.x, -h.point.z], centro), h.disco?.id ?? attivo);
  };
  tela.addEventListener('pointerleave', () => { suPunta(null); accendi(null); });
  tela.addEventListener('pointerup', rilascia);
  tela.addEventListener('pointercancel', rilascia);
  tela.addEventListener('wheel', ev => { ev.preventDefault(); avvicina(Math.exp(ev.deltaY * 0.001)); }, { passive: false });
  misura();

  return {
    inquadratura: () => ({ giro: vista.giro, alzata: vista.alzata, zoom: vista.distanza / raggio, esploso: vista.esploso, x: vista.x / raggio, z: vista.z / raggio }),
    attiva(id) {
      deseleziona();
      attivo = id;
      disegna();
    },
    cornice(nuovi) {
      if (JSON.stringify(nuovi) === JSON.stringify(margini)) return schedeOk; // le etichette lo ripetono a ogni fotogramma
      margini = nuovi;
      incornicia();
      disegna();
      return schedeOk;
    },
    esplodi(k) { vista.esploso = k; vista.y = 0; disegna(); },
    // appoggia a terra un disco (o lo risolleva): lo legge `quote`
    aTerra(id, si) {
      const d = dischi.find(x => x.id === id);
      if (!d) return;
      d.aTerra = si;
      vista.y = 0;
      disegna();
    },
    visibile(id, si) {
      if (id === 'contesto') { // non è un piano della pila: è la foto attorno
        if (fondo) fondo.visible = si;
        return disegna();
      }
      const d = dischi.find(x => x.id === id);
      if (!d) return;
      d.gruppo.visible = si;
      if (!si && d.oggetti.includes(scelto)) deseleziona();
      disegna();
    },
    deseleziona,
    // il navigatore: `v` sono gli assi (-1..1), `dt` i secondi del fotogramma
    muovi({ avanti = 0, lato = 0, gira = 0, inclina = 0, zoom = 0 }, dt) {
      vista.giro += gira * VEL.gira * GRADI * dt;
      vista.alzata = Math.min(1.5, Math.max(0.12, vista.alzata - inclina * VEL.inclina * GRADI * dt));
      if (avanti || lato) trasla(-lato * VEL.pila * dt, avanti * VEL.pila * dt);
      avvicina(Math.exp(-zoom * VEL.zoom * dt)); // ridisegna anche quando non si muove lo zoom
    },
    ruota(gradi) { vista.giro += gradi * GRADI; disegna(); },
    nord() { vista.giro = Math.round(vista.giro / (2 * Math.PI)) * 2 * Math.PI; disegna(); },
    centra() { Object.assign(vista, { giro: -0.5, alzata: 0.75, distanza: raggio * 5.5, x: 0, y: 0, z: 0 }); disegna(); },
    dallAlto(si) { vista.alzata = si ? 1.5 : 0.75; if (si) this.nord(); else disegna(); },
    distruggi() {
      cancelAnimationFrame(disegno);
      osservatore.disconnect();
      citta?.distruggi();
      segnaposti.distruggi();
      credito.remove();
      scena.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
      for (const m of Object.values(materiali)) m.dispose();
      materialeAlone.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      tela.remove();
    },
  };
}
