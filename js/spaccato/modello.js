// Spaccato 3D, parte pura: area scelta (cerchio o zona), metri locali attorno al centro e raggruppamento dei frammenti dei tile.
// Niente DOM né MapLibre (vedi tests/js/spaccato.test.mjs).

import { dentroAnello } from '../rndt/area.js';

export const RAGGIO = { min: 50, max: 1000, iniziale: 250 };
const M_PER_GRADO = 111320; // come in core/cerchio-raggio.js
const CIRCONFERENZA = 40075016.686;

export function limitaRaggio(n) {
  const v = Number(n);
  return Number.isFinite(v) ? Math.min(RAGGIO.max, Math.max(RAGGIO.min, v)) : RAGGIO.iniziale;
}

const scalaX = lat => M_PER_GRADO * Math.cos(lat * Math.PI / 180);
// x verso est, y verso nord, in metri dal centro
export const inMetri = ([lng, lat], c) => [(lng - c.lng) * scalaX(c.lat), (lat - c.lat) * M_PER_GRADO];
export const daMetri = ([x, y], c) => ({ lng: c.lng + x / scalaX(c.lat), lat: c.lat + y / M_PER_GRADO });

export const contornoCerchio = (raggio, passi = 128) => Array.from({ length: passi }, (_, i) => {
  const a = i / passi * 2 * Math.PI;
  return [Math.cos(a) * raggio, Math.sin(a) * raggio];
});

// Una o più zone ad anello [lng, lat] → centro, semilato del quadrato che le contiene tutte (fa le veci del raggio) e i loro
// contorni in metri: l'area è la loro unione.
export function areaZone(anelliZone) {
  const punti = anelliZone.flat(), lng = punti.map(p => p[0]), lat = punti.map(p => p[1]);
  const centro = { lng: (Math.min(...lng) + Math.max(...lng)) / 2, lat: (Math.min(...lat) + Math.max(...lat)) / 2 };
  const contorni = anelliZone.map(a => a.map(p => inMetri(p, centro)));
  return { centro, contorni, raggio: contorni.flat().reduce((r, [x, y]) => Math.max(r, Math.abs(x), Math.abs(y)), 0) };
}

// i segmenti si incrociano (estremi compresi nel caso generale)
const lato = ([ax, ay], [bx, by], [px, py]) => Math.sign((bx - ax) * (py - ay) - (by - ay) * (px - ax));
const incrociati = (a, b, c, d) => lato(a, b, c) !== lato(a, b, d) && lato(c, d, a) !== lato(c, d, b);

// La parte tocca la zona: ha un vertice dentro, ne contiene un vertice o ne attraversa il bordo.
function toccaContorno(parte, contorno) {
  const [x0, y0, x1, y1] = ingombro(parte);
  // solo i lati del contorno vicini alla parte: senza, è tutta dentro o tutta fuori e basta un vertice
  const vicini = [];
  for (let i = 0, j = contorno.length - 1; i < contorno.length; j = i++) {
    const a = contorno[j], b = contorno[i];
    if (Math.max(a[0], b[0]) >= x0 && Math.min(a[0], b[0]) <= x1 && Math.max(a[1], b[1]) >= y0 && Math.min(a[1], b[1]) <= y1) vicini.push([a, b]);
  }
  const cerchia = anelli(parte);
  if (!vicini.length) return dentroAnello(cerchia[0][0], contorno);
  return cerchia.some(anello => anello.some(p => dentroAnello(p, contorno)))
    || (parte.tipo === 'poligono' && vicini.some(([a]) => dentroAnello(a, parte.coordinate[0])))
    || cerchia.some(anello => anello.slice(1).some((q, i) => vicini.some(([a, b]) => incrociati(anello[i], q, a, b))));
}

// zoom MapLibre (tile da 512) al quale il diametro del cerchio occupa `latoPx` pixel
export const zoomPer = (lat, raggio, latoPx) =>
  Math.log2(CIRCONFERENZA * Math.cos(lat * Math.PI / 180) * latoPx / (512 * 2 * raggio));

// Catasto, PRG e gli altri dati dei PMTiles partono da zoom 12: per le aree più larghe si allarga il riquadro fotografato
// invece di allontanare la mappa.
const ZOOM_DATI = 12;
export const latoPer = (lat, raggio, lato) => Math.max(lato, Math.ceil(lato * 2 ** (ZOOM_DATI - zoomPer(lat, raggio, lato))) + 1);

export function riquadro(centro, raggio) {
  const so = daMetri([-raggio, -raggio], centro), ne = daMetri([raggio, raggio], centro);
  return [[so.lng, so.lat], [ne.lng, ne.lat]];
}

// Chiave che riunisce i frammenti di uno stesso elemento: il catasto per foglio e particella, altrimenti il fid.
// Senza né l'uno né l'altro resta la geometria (vedi `elementi`).
export function chiaveElemento(f) {
  const p = f.properties ?? {};
  return p.Foglio != null && p.Paricella != null ? `${p.Foglio}/${p.Paricella}` : p.fid ?? f.id;
}

// Strati disegnati come immagini, con i dati nei PMTiles: nello spaccato si vedono insieme. I vincoli sono linee: colore proprio.
export const CON_DATI = { prg: {}, vincoli: { colore: 0x6741d9 } };

// I tile tagliano le feature lungo un meridiano o un parallelo: quei tratti non sono confini veri.
export const suTaglio = ([ax, ay], [bx, by]) => Math.abs(ax - bx) < 1e-3 || Math.abs(ay - by) < 1e-3;

// Segmenti [[x, y], [x, y]] → triangoli (x, y, z) larghi `largo` metri sul piano: le linee da 1 px non si vedono.
export function nastro(segmenti, largo) {
  return segmenti.flatMap(([[ax, ay], [bx, by]]) => {
    const l = Math.hypot(bx - ax, by - ay);
    if (!l) return [];
    const nx = (ay - by) / l * largo / 2, ny = (bx - ax) / l * largo / 2;
    const a1 = [ax + nx, 0, -(ay + ny)], a2 = [ax - nx, 0, -(ay - ny)], b1 = [bx + nx, 0, -(by + ny)], b2 = [bx - nx, 0, -(by - ny)];
    return [a1, a2, b1, b1, a2, b2].flat();
  });
}

const TIPI = {
  Polygon: ['poligono', c => [c]], MultiPolygon: ['poligono', c => c],
  LineString: ['linea', c => [c]], MultiLineString: ['linea', c => c],
  Point: ['punto', c => [c]], MultiPoint: ['punto', c => c],
};

const anelli = parte => (parte.tipo === 'poligono' ? parte.coordinate : parte.tipo === 'linea' ? [parte.coordinate] : [[parte.coordinate]]);

// rettangolo d'ingombro di una parte: [x0, y0, x1, y1]
function ingombro(parte) {
  const r = [Infinity, Infinity, -Infinity, -Infinity];
  for (const anello of anelli(parte)) for (const [x, y] of anello) {
    r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], y); r[2] = Math.max(r[2], x); r[3] = Math.max(r[3], y);
  }
  return r;
}

// il cerchio (centrato nell'origine) tocca l'ingombro
const toccaCerchio = ([x0, y0, x1, y1], raggio) =>
  Math.hypot(Math.max(x0, 0, -x1), Math.max(y0, 0, -y1)) <= raggio;

// Feature dei tile (tagliate e ripetute) → elementi interi in metri, dal più grande al più piccolo.
export function elementi(features, { centro, raggio, contorni, chiave }) {
  const gruppi = new Map();
  for (const f of features) {
    const tipo = TIPI[f.geometry?.type];
    if (!tipo) continue;
    const [nome, dividi] = tipo;
    const converti = nome === 'poligono' ? p => p.map(a => a.map(c => inMetri(c, centro)))
      : nome === 'linea' ? p => p.map(c => inMetri(c, centro)) : p => inMetri(p, centro);
    const parti = dividi(f.geometry.coordinates)
      .map(p => ({ tipo: nome, coordinate: converti(p) }))
      .filter(p => (contorni ? contorni.some(c => toccaContorno(p, c)) : toccaCerchio(ingombro(p), raggio)));
    if (!parti.length) continue;
    const k = `${f.sourceLayer ?? ''}:${chiave(f) ?? JSON.stringify(f.geometry.coordinates)}`;
    if (!gruppi.has(k)) gruppi.set(k, { chiave: k, proprieta: f.properties ?? {}, volume: f.volume, parti: new Map() });
    for (const p of parti) gruppi.get(k).parti.set(JSON.stringify(p.coordinate), p); // tile sovrapposti: stessa parte una volta
  }
  const area = e => e.parti.reduce((s, p) => { const [x0, y0, x1, y1] = ingombro(p); return s + (x1 - x0) * (y1 - y0); }, 0);
  return [...gruppi.values()].map(g => ({ ...g, parti: [...g.parti.values()] }))
    .map(e => [area(e), e]).sort((a, b) => b[0] - a[0]).map(([, e]) => e);
}

// Albero circoscrizione → quartiere → UPL. Ci si basa sulla circoscrizione della UPL: nei dati un quartiere può avere UPL in
// due circoscrizioni, e allora compare in entrambe con le sue UPL di ciascuna.
export function albero(gruppi) {
  return gruppi.circoscrizioni.map(zona => {
    const sue = gruppi.upl.filter(u => u.circoscrizione === zona.nome);
    return {
      zona,
      quartieri: gruppi.quartieri.map(q => ({ zona: q, upl: sue.filter(u => u.quartiere === q.nome) })).filter(q => q.upl.length),
    };
  });
}

// Anelli della sagoma per le UPL scelte (Set di nomi): una circoscrizione o un quartiere completi usano il loro confine,
// senza le divisioni interne.
export function anelliScelti(gruppi, scelte) {
  const tutte = lista => lista.length > 0 && lista.every(u => scelte.has(u.nome));
  const anelli = new Set();
  for (const c of albero(gruppi)) {
    if (tutte(c.quartieri.flatMap(q => q.upl))) { anelli.add(c.zona.anello); continue; }
    for (const q of c.quartieri) {
      if (tutte(gruppi.upl.filter(u => u.quartiere === q.zona.nome))) anelli.add(q.zona.anello);
      else for (const u of q.upl) if (scelte.has(u.nome)) anelli.add(u.anello);
    }
  }
  return [...anelli];
}

// Le UPL della zona scelta nei filtri (core/zone.js): chiave «Circoscrizione|Quartiere|UPL», troncata al livello.
export function uplDaZona(gruppi, { livello, chiave } = {}) {
  if (!livello || !chiave) return [];
  const [circ, quart, upl] = chiave.split('|');
  return gruppi.upl.filter(u => u.circoscrizione === circ && (quart === undefined || u.quartiere === quart) && (upl === undefined || u.nome === upl));
}

// Dove cercare le legende di un piano (`ids`: i suoi strati). `legende` è l'elenco di `raccogliLegende`.
export const selettoriLegenda = (ids, legende) => [...new Set(ids.flatMap(id => [
  `[data-legenda-tema="${id}"]`,
  ...legende.filter(l => l.strati.includes(id)).map(l => l.selettore),
  `[data-legenda-strato="${id}"]`,
]))];

// La camera della pila gira di `giro` radianti attorno all'asse verticale: la direzione guardata, in gradi dal nord.
export const azimutScena = giro => -giro * 180 / Math.PI;

// Pan della pila: il nuovo bersaglio della camera perché il contenuto segua un trascinamento di (dx, dy) pixel.
// `mpp` = metri per pixel alla distanza del bersaglio; in verticale il piano è di scorcio, tanto più quanto la camera è bassa.
export function spostaBersaglio({ x, z }, giro, alzata, dx, dy, mpp, limite) {
  const avanti = dy * mpp / Math.max(0.3, Math.sin(alzata));
  const entro = v => Math.min(limite, Math.max(-limite, v));
  return {
    x: entro(x - Math.cos(giro) * dx * mpp - Math.sin(giro) * avanti),
    z: entro(z + Math.sin(giro) * dx * mpp - Math.cos(giro) * avanti),
  };
}

// La quota di ogni disco visibile, dal basso: quelli a terra stanno a zero e non occupano posto; gli altri si
// ricompattano un passo sopra il suolo. La città è alta: sta un po' più su, per non coprire il disco sotto.
// `k` è la separazione del cursore; `mezzeria` è la quota a metà pila, dove guarda la camera.
export function quote(dischi, passo, k) {
  let posto = dischi.some(d => d.aTerra) ? 1 : 0;
  const y = dischi.map(d => d.aTerra ? 0 : (posto++ + (d.alto && posto > 1 ? 0.5 : 0)) * passo * k);
  return { y, mezzeria: dischi.every(d => d.aTerra) ? 0 : (posto - 1) * passo * k / 2 };
}

// In che ordine cercare l'oggetto puntato: i dischi che il raggio attraversa, dal più vicino. I confini coprono tutta
// l'area e prenderebbero ogni clic: si provano per ultimi. Alla stessa quota vince l'ultimo dell'elenco, che è
// disegnato sopra. `origineY` e `direzioneY` sono quelle del raggio.
export function ordineDischi(dischi, origineY, direzioneY) {
  const distanza = d => (d.y - origineY) / direzioneY;
  return [...dischi].reverse().filter(d => distanza(d) > 0).sort((a, b) => !!a.confine - !!b.confine || distanza(a) - distanza(b));
}

// La distanza di un punto dello schermo dal contorno (un anello di punti, chiuso da sé).
export function distanzaContorno([x, y], anello) {
  return Math.min(...anello.map(([ax, ay], i) => {
    const [bx, by] = anello[(i + 1) % anello.length];
    const dx = bx - ax, dy = by - ay;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - ax - k * dx, y - ay - k * dy);
  }));
}

// Immagine SDF di MapLibre (alfa 191 sul bordo) → pixel a colori: la sagoma, l'alone attorno, il resto trasparente.
export function tingiSdf(dati, colore, alone) {
  const out = new Uint8ClampedArray(dati.length);
  for (let i = 0; i < dati.length; i += 4) {
    const a = dati[i + 3];
    if (a >= 110) out.set([...(a >= 185 ? colore : alone), 255], i);
  }
  return out;
}

// Il filtro di un layer chiede i grappoli (`has point_count`), da solo o dentro un `all`: la negazione non conta.
export const eGrappolo = f => Array.isArray(f) && (f[0] === 'has' ? f[1] === 'point_count' : f[0] === 'all' && f.slice(1).some(eGrappolo));

// Il valore di un'espressione `['step', …]` di MapLibre per `n`; una costante resta com'è.
export function valoreStep(espressione, n) {
  if (!Array.isArray(espressione) || espressione[0] !== 'step') return espressione;
  const [, , base, ...soglie] = espressione;
  let v = base;
  for (let i = 0; i < soglie.length && n >= soglie[i]; i += 2) v = soglie[i + 1];
  return v;
}

// L'albero di un grappolo senza ciò che sta fuori area: se resta un solo figlio, è lui.
export function potaSpilli(nodo, dentro) {
  if (!nodo.figli) return dentro(nodo) ? nodo : null;
  const figli = nodo.figli.map(f => potaSpilli(f, dentro)).filter(Boolean);
  return figli.length > 1 ? { ...nodo, figli } : figli[0] ?? null;
}

// Le schede fisse degli strati, fuori dalla pila: lati alternati nell'ordine di `ancore` (dall'alto della pila, così
// non saltano mentre si gira). In ogni lato ognuna sta all'altezza del suo disco, o appena sotto la precedente.
// `ancore`: [{ id, sx: [x, y], dx: [x, y] }] in pixel; `area`: tela, margini riservati e misura della scheda.
export function disponiEtichette(ancore, { largo, alto, sinistra, destra, sopra, sotto, w, h, distacco }) {
  if (largo - sinistra - destra < 3 * w) return []; // coprirebbero la pila
  const dentro = ([x, y]) => x >= 0 && x <= largo && y >= 0 && y <= alto;
  const voci = ancore.filter(a => dentro(a.sx) || dentro(a.dx))
    .map((v, i) => ({ id: v.id, lato: i % 2 ? 'dx' : 'sx', a: v[i % 2 ? 'dx' : 'sx'] }));
  const fondo = alto - sotto - h;
  for (const lato of ['sx', 'dx']) {
    const colonna = voci.filter(v => v.lato === lato).sort((p, q) => p.a[1] - q.a[1]);
    const passo = h + distacco;
    if ((colonna.length - 1) * passo > fondo - sopra) { // non ci stanno: distribuite, anche accavallate
      colonna.forEach((v, i) => { v.y = sopra + (fondo - sopra) * i / (colonna.length - 1); });
      continue;
    }
    let libera = sopra;
    for (const v of colonna) { v.y = Math.max(libera, v.a[1] - h / 2); libera = v.y + passo; }
    let limite = fondo;
    for (const v of [...colonna].reverse()) { v.y = Math.min(v.y, limite); limite = v.y - passo; }
  }
  return voci.map(({ id, lato, y, a }) => {
    const x = lato === 'sx' ? sinistra : largo - destra - w;
    return { id, lato, x, y, da: [lato === 'sx' ? x + w : x, y + h / 2], a };
  });
}

// Con le etichette accese la pila sta fra le due colonne: di quanti pixel spostarne il centro e quanto stringerla.
// `diametro` è quanto è larga a schermo alla distanza di partenza; la pila non si stringe oltre metà.
export function corniceEtichette({ largo, sinistra, destra, w, diametro }) {
  const da = sinistra + w + 8, a = largo - destra - w - 8;
  // `ok`: ci sono le schede. Senza spazio ai lati, o se la pila ne avrebbe meno di metà, non si mostrano
  if (largo - sinistra - destra < 3 * w || a - da < 0.5 * diametro) return { dx: 0, zoom: 1, ok: false };
  return { dx: (da + a - largo) / 2, zoom: Math.min(1, (a - da) / diametro), ok: true };
}
