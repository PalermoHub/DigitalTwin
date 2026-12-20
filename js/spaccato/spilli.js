// I segnaposti in piedi della pila: icone e grappoli rivolti sempre alla camera, a misura fissa sullo schermo, con spessore,
// riflesso e ombra a terra, sopra uno stelo. Un grappolo al clic si apre nei suoi figli.
import { inMetri, potaSpilli } from './modello.js';
import { dentroAnello } from '../rndt/area.js';

const MISURA = 0.8; // pixel a schermo per punto d'immagine della mappa

const conta = n => (n.figli ? n.figli.reduce((s, f) => s + conta(f), 0) : 1);
const tela = (largo, alto) => Object.assign(document.createElement('canvas'), { width: largo, height: alto });

// il disco di un grappolo (o, senza numero, un bollino)
export function bolloGrappolo(numero, colore, raggio) {
  const lato = raggio * 2 + 4, c = tela(lato * 2, lato * 2), g = c.getContext('2d');
  g.scale(2, 2);
  g.beginPath();
  g.arc(lato / 2, lato / 2, raggio, 0, 2 * Math.PI);
  g.fillStyle = colore;
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = '#fff';
  g.stroke();
  if (numero) {
    g.fillStyle = '#fff';
    g.font = 'bold 12px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(numero, lato / 2, lato / 2 + 0.5);
  }
  return { tela: c, largo: lato, alto: lato };
}

// L'immagine piatta diventa un oggetto: spessore scuro verso il basso, ombra morbida e riflesso in alto.
// Restituisce anche di quanto il disegno cresce ai lati e sotto, in frazione dell'originale.
function rilievo(origine) {
  const { width: w, height: h } = origine;
  const spessore = Math.max(2, Math.round(h * 0.11)), margine = Math.round(h * 0.14);
  const scura = tela(w, h), s = scura.getContext('2d');
  s.drawImage(origine, 0, 0);
  s.globalCompositeOperation = 'source-atop';
  s.fillStyle = 'rgba(0,0,0,0.5)';
  s.fillRect(0, 0, w, h);
  const faccia = tela(w, h), f = faccia.getContext('2d');
  f.drawImage(origine, 0, 0);
  f.globalCompositeOperation = 'source-atop';
  const luce = f.createLinearGradient(0, 0, 0, h);
  luce.addColorStop(0, 'rgba(255,255,255,0.45)');
  luce.addColorStop(0.45, 'rgba(255,255,255,0)');
  luce.addColorStop(1, 'rgba(0,0,0,0.25)');
  f.fillStyle = luce;
  f.fillRect(0, 0, w, h);
  const c = tela(w + 2 * margine, h + spessore + 2 * margine), g = c.getContext('2d');
  g.shadowColor = 'rgba(0,0,0,0.45)';
  g.shadowBlur = margine;
  g.drawImage(scura, margine, margine + spessore);
  g.shadowColor = 'transparent';
  for (let i = spessore - 1; i > 0; i--) g.drawImage(scura, margine, margine + i);
  g.drawImage(faccia, margine, margine);
  return { tela: c, largo: c.width / w, alto: c.height / h, piede: (margine + spessore) / c.height };
}

// l'ombra a terra: una macchia schiacciata, anch'essa a misura fissa
function macchia() {
  const c = tela(64, 32), g = c.getContext('2d');
  g.scale(1, 0.5);
  const sfuma = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  sfuma.addColorStop(0, 'rgba(0,0,0,0.5)');
  sfuma.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sfuma;
  g.fillRect(0, 0, 64, 64);
  return c;
}

export function creaSpilli({ THREE, centro, raggio, contorni, materiale }) {
  const rilievi = new Map(); // canvas d'origine → texture in rilievo
  const sprite = new Set();
  let scalaSchermo = 0;
  let altoStelo = 0; // cambia con la distanza: lo stelo resta lungo uguale sullo schermo
  const asta = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0], 3));
  const ombra = new THREE.CanvasTexture(macchia());
  const materialeOmbra = new THREE.SpriteMaterial({ map: ombra, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false });
  const dimensiona = s => {
    const [stelo, terra] = s.userData.altri;
    s.scale.set(s.userData.px[0] * scalaSchermo, s.userData.px[1] * scalaSchermo, 1);
    terra.scale.set(20 * scalaSchermo, 10 * scalaSchermo, 1);
    s.position.y = stelo.scale.y = altoStelo || 1;
  };
  const inPunto = n => inMetri(n.lngLat, centro);
  const dentro = n => contorni.some(a => dentroAnello(inPunto(n), a));

  function uno(nodo, disco) {
    // al bordo dell'area un grappolo perde dei figli: il numero è quello di ciò che si aprirà
    if (nodo.figli && conta(nodo) !== nodo.numero) {
      const numero = conta(nodo);
      Object.assign(nodo, { numero }, bolloGrappolo(numero, nodo.tinta, nodo.disco));
    }
    let r = rilievi.get(nodo.tela);
    if (!r) {
      r = rilievo(nodo.tela);
      r.mappa = new THREE.CanvasTexture(r.tela);
      r.mappa.colorSpace = THREE.SRGBColorSpace;
      rilievi.set(nodo.tela, r);
    }
    const [x, y] = inPunto(nodo);
    const segno = new THREE.Sprite(new THREE.SpriteMaterial({ map: r.mappa, depthTest: false, depthWrite: false, sizeAttenuation: false }));
    const largo = nodo.largo * r.largo * MISURA, alto = nodo.alto * r.alto * MISURA;
    // il piede sul punto, con lo scarto dello stile (i punti sovrapposti a raggiera)
    segno.center.set(0.5 - nodo.scarto[0] / (nodo.largo * r.largo), r.piede + nodo.scarto[1] / (nodo.alto * r.alto));
    segno.position.set(x, 0, -y);
    segno.renderOrder = disco.ordine;
    const stelo = new THREE.Line(asta, materiale);
    stelo.position.set(x, 0, -y);
    stelo.renderOrder = disco.ordine - 500;
    const terra = new THREE.Sprite(materialeOmbra);
    terra.position.set(x, 0, -y);
    terra.renderOrder = disco.ordine - 501;
    // il più vicino, non il primo: nelle zone grandi la tolleranza è di decine di metri
    let oggetto = null, minima = raggio * 0.01;
    if (!nodo.figli) for (const o of disco.punti) {
      const [u, v] = o.userData.elemento.parti[0].coordinate;
      const d = Math.hypot(u - x, v - y);
      if (d < minima) { oggetto = o; minima = d; }
    }
    segno.userData = { punto: [x, y], oggetto, px: [largo, alto], nodo, altri: [stelo, terra] };
    dimensiona(segno);
    disco.gruppo.add(terra, stelo, segno);
    disco.insieme.add(segno);
    sprite.add(segno);
  }

  function togli(segno, insieme) {
    for (const o of [segno, ...segno.userData.altri]) o.removeFromParent();
    segno.material.dispose();
    insieme.delete(segno);
    sprite.delete(segno);
  }

  const dischi = new Map(); // insieme degli sprite di un disco → il disco

  return {
    // gli sprite del disco, aggiornati quando un grappolo si apre
    pianta(elenco, gruppo, oggetti, ordine) {
      const disco = { gruppo, ordine, punti: oggetti.filter(o => o.userData.tipo === 'punto'), insieme: new Set() };
      dischi.set(disco.insieme, disco);
      for (const nodo of elenco) {
        const tenuto = potaSpilli(nodo, dentro);
        if (tenuto) uno(tenuto, disco);
      }
      return disco.insieme;
    },
    // apre un grappolo; falso se è un punto singolo
    apri(segno, { spilli }) {
      const { figli } = segno.userData.nodo;
      if (!figli) return false;
      const disco = dischi.get(spilli);
      togli(segno, spilli);
      for (const f of figli) uno(f, disco);
      return true;
    },
    // a misura fissa: la scala di uno sprite senza prospettiva è in frazioni dell'altezza della vista
    misura(altezza, fov) {
      scalaSchermo = 2 * Math.tan(fov * Math.PI / 360) / altezza;
      sprite.forEach(dimensiona);
    },
    // a ogni ridisegno: a distanza `d` dalla camera lo stelo è lungo 22 pixel
    quota(d) {
      altoStelo = 22 * scalaSchermo * d;
      sprite.forEach(dimensiona);
    },
    distruggi() {
      for (const r of rilievi.values()) r.mappa.dispose();
      asta.dispose();
      ombra.dispose();
      materialeOmbra.dispose();
    },
  };
}
