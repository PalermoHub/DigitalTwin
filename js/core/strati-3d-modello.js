// Parti pure della pila 3D dello Spaccato: quali piani mostrare, l'etichetta di un elemento e i comandi del navigatore.
// Niente DOM né MapLibre qui (vedi tests/js/strati-3d.test.mjs).
import { t } from './i18n.js';

const visibile = l => (l.layout?.visibility ?? 'visible') !== 'none';

// Un piano per strato acceso del pannello, nell'ordine di disegno della mappa (il primo sta sotto), più:
// - la base cartografica, sotto a tutto, se ha qualche layer visibile;
// - «altri», i layer visibili che nessuno strato dei moduli possiede (RNDT, I miei layer, mappe aggiunte),
//   esclusi quelli che leggono una sorgente dei moduli (sono i layer di servizio: clic, evidenze).
// stile: map.getStyle().layers · strati: [{ id, etichetta, layers }] · acceso(id) · eBase(idLayer)
export function gruppiStrati(stile, strati, acceso, eBase) {
  const posizione = new Map(stile.map((l, i) => [l.id, i]));
  const perId = new Map(stile.map(l => [l.id, l]));
  const vivi = ids => ids.filter(id => perId.has(id) && visibile(perId.get(id)));
  const gruppi = [];
  const base = stile.filter(l => eBase(l.id) && visibile(l)).map(l => l.id);
  if (base.length) gruppi.push({ id: 'base', base: true, layers: base });
  const posseduti = new Set();
  const sorgentiModuli = new Set();
  for (const s of strati) {
    for (const id of s.layers) { posseduti.add(id); const src = perId.get(id)?.source; if (src) sorgentiModuli.add(src); }
    if (!acceso(s.id)) continue;
    const layers = vivi(s.layers);
    if (layers.length) gruppi.push({ id: s.id, etichetta: s.etichetta, layers });
  }
  const altri = stile.filter(l => visibile(l) && !eBase(l.id) && !posseduti.has(l.id) && l.type !== 'background'
    && !(l.source && sorgentiModuli.has(l.source))).map(l => l.id);
  if (altri.length) gruppi.push({ id: 'altri', altri: true, layers: altri });
  const quota = g => (g.base ? -1 : Math.min(...g.layers.map(id => posizione.get(id))));
  return gruppi.sort((a, b) => quota(a) - quota(b));
}

// Rilievo 3D ed elevazione diventano un solo piano «terreno», in fondo alla pila: l'elevazione colorata va drappeggiata
// sul rilievo (strati-3d-terreno.js), da sola su un piano piatto perderebbe le altezze.
export const STRATI_TERRENO = ['rilievo3d', 'elevazione'];
export function unisciTerreno(gruppi, ids = STRATI_TERRENO) {
  const suoi = gruppi.filter(g => ids.includes(g.id));
  if (!suoi.length) return gruppi;
  const terreno = { id: 'terreno', terreno: true, strati: suoi.map(g => g.id), layers: suoi.flatMap(g => g.layers) };
  return [terreno, ...gruppi.filter(g => !ids.includes(g.id))];
}

// Un'etichetta per una feature qualsiasi, dalle sue proprietà (per gli strati senza un modello di tooltip):
// il catasto come foglio e particella, altrimenti il campo più parlante tra quelli noti e, se c'è, un secondo campo
// come dettaglio; in mancanza, il primo testo o il primo numero che non sia un identificativo.
const CHIAVI = ['nome', 'name', 'denominazione', 'denominaz', 'titolo', 'title', 'route_long_name', 'route_short_name', 'linea',
  'zto', 'zona', 'descrizion', 'descrizione', 'descrizone', 'tipo', 'categoria', 'indirizzo', 'quartiere', 'circoscriz', 'circoscrizione', 'sezione', 'classe'];
const IDENTIFICATIVO = /^(fid|id|id1|ogc_fid|objectid|gid|cod_istat|cod_cat)$/i;
export function etichettaFeature(p) {
  if (!p) return null;
  const chiavi = Object.keys(p);
  const trova = n => chiavi.find(k => k.toLowerCase() === n);
  const vale = k => k != null && p[k] != null && typeof p[k] !== 'object' && String(p[k]).trim() !== '';
  const foglio = trova('foglio'), particella = trova('paricella') ?? trova('particella');
  if (vale(foglio) && vale(particella)) return { foglio: String(p[foglio]), particella: String(p[particella]) };
  const trovate = CHIAVI.map(trova).filter(vale);
  if (trovate.length) {
    const circoscrizione = /^circoscriz/i.test(trovate[0]) && String(p[trovate[0]]).length <= 6;
    const titolo = circoscrizione ? t('strati3d.circoscrizione', { n: p[trovate[0]] }) : String(p[trovate[0]]);
    const sotto = trovate.slice(1).map(k => String(p[k])).find(v => v !== titolo && v.length <= 80) ?? '';
    return { titolo, sotto };
  }
  const testo = chiavi.find(k => !IDENTIFICATIVO.test(k) && typeof p[k] === 'string' && p[k].trim());
  if (testo) return { titolo: p[testo], sotto: '' };
  const numero = chiavi.find(k => !IDENTIFICATIVO.test(k) && typeof p[k] === 'number');
  return numero ? { titolo: `${numero}: ${p[numero].toLocaleString()}`, sotto: '' } : null;
}

// Strati disegnati come immagini (PRG e vincoli) o con dati altrove: per il tooltip si interrogano i layer invisibili
// che l'app usa per la scheda. Le chiavi sono gli id degli strati del pannello.
export const LAYER_DA_INTERROGARE = {
  prg: ['prg-zto-hit', 'prg-ns-hit', 'prg-cs-hit'],
  vincoli: ['prg-va-hit', 'prg-vl-hit'],
  catasto: ['catasto-hit'],
  omi: ['omi-hit'],
  immobili: ['immobili-hit'],
  edificato: ['edifici-hit'],
  edifici3d: ['edifici-hit'],
  coropletico: ['pop-hit'],
  rilievo3d: ['griglia-hit'],
  elevazione: ['griglia-hit'],
};
// i layer da interrogare per un piano della pila (il terreno riunisce più strati)
export const layerDaInterrogare = g => [...new Set([...g.layers, ...(g.strati ?? [g.id]).flatMap(id => LAYER_DA_INTERROGARE[id] ?? [])])];

// ── Movimento continuo, come in un videogioco ──
// Tasti tenuti, joystick e pulsanti tenuti danno cinque assi in -1..1; la velocità li insegue con un'accelerazione
// morbida (avvicina) e ogni fotogramma sposta la camera di velocità × tempo. Così il moto parte e si ferma senza scatti
// e non dipende dalla ripetizione dei tasti del sistema.
export const ASSI = ['avanti', 'lato', 'gira', 'inclina', 'zoom'];
// per codice del tasto (ev.code, indipendente dalla tastiera): [asse, verso]; con Maiusc le frecce su e giù inclinano
const TASTI = {
  KeyW: ['avanti', 1], ArrowUp: ['avanti', 1], KeyS: ['avanti', -1], ArrowDown: ['avanti', -1],
  KeyA: ['gira', 1], ArrowLeft: ['gira', 1], KeyD: ['gira', -1], ArrowRight: ['gira', -1],
  KeyQ: ['lato', -1], KeyE: ['lato', 1], KeyR: ['inclina', 1], KeyF: ['inclina', -1],
  Equal: ['zoom', 1], NumpadAdd: ['zoom', 1], Minus: ['zoom', -1], NumpadSubtract: ['zoom', -1],
};
export const tastoDiMoto = code => code in TASTI;
export function assiDaTasti(premuti, maiuscolo = false) {
  const assi = Object.fromEntries(ASSI.map(a => [a, 0]));
  for (const code of premuti) {
    let [asse, verso] = TASTI[code] ?? [];
    if (!asse) continue;
    if (maiuscolo && (code === 'ArrowUp' || code === 'ArrowDown')) asse = 'inclina';
    assi[asse] += verso;
  }
  return assi;
}
// somma di più sorgenti, ogni asse tenuto in -1..1
export const sommaAssi = (...fonti) => Object.fromEntries(ASSI.map(a => [a, Math.max(-1, Math.min(1, fonti.reduce((s, f) => s + (f[a] ?? 0), 0)))]));
// la velocità insegue gli assi: `ritmo` più alto = più reattiva; sotto una soglia si ferma del tutto
export function avvicina(vel, scopo, dt, ritmo = 7) {
  const m = 1 - Math.exp(-dt * ritmo);
  for (const a of ASSI) {
    vel[a] += ((scopo[a] ?? 0) - vel[a]) * m;
    if (!scopo[a] && Math.abs(vel[a]) < 1e-3) vel[a] = 0;
  }
  return vel;
}
// Joystick: spostamento della manopola (dx, dy) in px su un raggio → avanti (su = avanti) e lato, con una zona morta al
// centro e una curva che rende fini i movimenti piccoli.
export function assiJoystick(dx, dy, raggio, morta = 0.12) {
  const d = Math.hypot(dx, dy) / raggio;
  if (d < morta) return { avanti: 0, lato: 0 };
  const k = Math.min(1, (d - morta) / (1 - morta)) ** 1.6 / d;
  return { avanti: -dy / raggio * k, lato: dx / raggio * k };
}
