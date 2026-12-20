import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { RAGGIO, limitaRaggio, inMetri, daMetri, zoomPer, riquadro, elementi, suTaglio, nastro, chiaveElemento, CON_DATI, areaZone, contornoCerchio, albero, anelliScelti, latoPer, uplDaZona, selettoriLegenda, azimutScena, spostaBersaglio, tingiSdf, valoreStep, potaSpilli, eGrappolo, quote, ordineDischi, disponiEtichette, corniceEtichette } from '../../js/spaccato/modello.js';
import { gruppiDaZone } from '../../js/core/stampa-aree.js';
import { GERARCHIA } from '../../js/core/gerarchia.js';

// i confini veri stanno nel repository dei dati di popolazione, accanto a questo: senza, il controllo si salta
const FILE_ZONE = new URL('../../../palermo_popolazione/data/confini_zone.json', import.meta.url);

const centro = { lng: 13.36, lat: 38.115 };
const vicino = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
// quadrato di lato `l` metri centrato in (x, y) metri dal centro
const quadrato = (x, y, l) => [[[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]
  .map(([a, b]) => { const p = daMetri([x + a * l / 2, y + b * l / 2], centro); return [p.lng, p.lat]; })];
const feature = (props, coordinates, type = 'Polygon', sorgente = 'zto') => ({ properties: props, sourceLayer: sorgente, geometry: { type, coordinates } });
const fid = f => f.properties.fid;

test('raggio: nei limiti, e il valore iniziale se non è un numero', () => {
  assert.equal(limitaRaggio(10), 50);
  assert.equal(limitaRaggio(5000), 1000);
  assert.equal(limitaRaggio('300'), 300);
  assert.equal(limitaRaggio('boh'), RAGGIO.iniziale);
});

test('metri e gradi: andata e ritorno', () => {
  const [, y] = inMetri([13.361, 38.116], centro);
  vicino(y, 111.32, 0.1);
  const p = daMetri(inMetri([13.361, 38.116], centro), centro);
  vicino(p.lng, 13.361, 1e-9);
  vicino(p.lat, 38.116, 1e-9);
});

test('zoom: il diametro occupa il lato in pixel', () => {
  const z = zoomPer(38.115, 250, 1200);
  const mpp = 40075016.686 * Math.cos(38.115 * Math.PI / 180) / (512 * 2 ** z);
  vicino(mpp * 1200, 500, 0.001);
});

test('riquadro: contiene il cerchio', () => {
  const [[o, s], [e, n]] = riquadro(centro, 100);
  vicino(inMetri([o, s], centro)[0], -100);
  vicino(inMetri([e, n], centro)[1], 100);
});

test('elementi: i frammenti con lo stesso fid diventano un elemento', () => {
  const r = elementi([feature({ fid: 7 }, quadrato(0, 0, 20)), feature({ fid: 7 }, quadrato(20, 0, 20))], { centro, raggio: 100, chiave: fid });
  assert.equal(r.length, 1);
  assert.equal(r[0].parti.length, 2);
});

test('elementi: senza chiave non si fondono, ma i doppioni identici sì', () => {
  const a = feature({}, quadrato(0, 0, 20)), b = feature({}, quadrato(40, 0, 20));
  const r = elementi([a, b, structuredClone(a)], { centro, raggio: 100, chiave: fid });
  assert.equal(r.length, 2);
  assert.equal(r.reduce((n, e) => n + e.parti.length, 0), 2);
});

test('elementi: lo stesso fid in livelli diversi resta distinto', () => {
  const r = elementi([feature({ fid: 1 }, quadrato(0, 0, 20)), feature({ fid: 1 }, quadrato(0, 0, 20), 'Polygon', 'ns')], { centro, raggio: 100, chiave: fid });
  assert.equal(r.length, 2);
});

test('elementi: fuori dal cerchio si scarta, chi lo contiene resta', () => {
  const r = elementi([feature({ fid: 1 }, quadrato(500, 500, 20)), feature({ fid: 2 }, quadrato(0, 0, 2000))], { centro, raggio: 100, chiave: fid });
  assert.deepEqual(r.map(e => e.chiave), ['zto:2']);
});

test('elementi: multipoligoni, linee e punti; i grandi prima', () => {
  const p = daMetri([0, 0], centro), q = daMetri([30, 0], centro);
  const r = elementi([
    feature({ fid: 1 }, [quadrato(0, 0, 10), quadrato(30, 0, 10)], 'MultiPolygon'),
    feature({ fid: 2 }, quadrato(0, 0, 80)),
    feature({ fid: 3 }, [[p.lng, p.lat], [q.lng, q.lat]], 'LineString'),
    feature({ fid: 4 }, [p.lng, p.lat], 'Point'),
  ], { centro, raggio: 100, chiave: fid });
  assert.equal(r[0].chiave, 'zto:2');
  assert.equal(r.find(e => e.chiave === 'zto:1').parti.length, 2);
  assert.equal(r.find(e => e.chiave === 'zto:3').parti[0].tipo, 'linea');
  assert.equal(r.find(e => e.chiave === 'zto:4').parti[0].tipo, 'punto');
});

test('chiave: foglio e particella, poi fid, poi id', () => {
  assert.equal(chiaveElemento({ properties: { Foglio: 3, Paricella: 12, fid: 9 } }), '3/12');
  assert.equal(chiaveElemento({ properties: { fid: 9 }, id: 2 }), 9);
  assert.equal(chiaveElemento({ properties: {}, id: 2 }), 2);
  assert.equal(chiaveElemento({ properties: {} }), undefined);
});

test('tagli dei tile: i tratti lungo un meridiano o un parallelo non si disegnano', () => {
  assert.equal(suTaglio([10, 0], [10, 25]), true);
  assert.equal(suTaglio([0, -4], [30, -4]), true);
  assert.equal(suTaglio([0, 0], [10, 0.4]), false);
});

test('nastro: un segmento diventa due triangoli larghi quanto richiesto', () => {
  const v = nastro([[[0, 0], [10, 0]]], 2);
  assert.equal(v.length, 18);
  const z = v.filter((_, i) => i % 3 === 2);
  assert.equal(Math.max(...z) - Math.min(...z), 2);
  assert.deepEqual(nastro([[[1, 1], [1, 1]]], 2), []);
});

test('PRG e vincoli mostrano immagine e dati insieme', () => {
  assert.deepEqual(Object.keys(CON_DATI), ['prg', 'vincoli']);
});

test('i moduli sono quelli della mappa principale', () => {
  const leggi = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
  const app = leggi('js/app.js'), qui = leggi('js/spaccato/moduli.js');
  for (const re of [/^(?:export )?const MODULI = (.*);$/m, /^(?:export )?const DIFFERITI = (.*);$/m]) assert.equal(qui.match(re)[1], app.match(re)[1]);
});

test('elementi: il volume (altezza e colore del layer estruso) resta sull\'elemento', () => {
  const f = { ...feature({ fid: 9 }, quadrato(0, 0, 20)), volume: { altezza: 12, base: 0, colore: '#123456', opacita: 0.85 } };
  assert.deepEqual(elementi([f], { centro, raggio: 100, chiave: fid })[0].volume, f.volume);
});

test('separazione: il cursore arriva a zero, dischi sovrapposti', () => {
  const html = readFileSync(new URL('../../spaccato.html', import.meta.url), 'utf8');
  assert.match(html, /id="sp-esplodi" min="0"/);
});

// --- territorio a forma di poligono (circoscrizione, quartiere, UPL) ---
// una L larga 200 m: manca il quadrante in alto a destra
const ELLE = [[-100, -100], [100, -100], [100, 0], [0, 0], [0, 100], [-100, 100], [-100, -100]];
const anelloElle = ELLE.map(p => { const g = daMetri(p, centro); return [g.lng, g.lat]; });

test('zona: centro e semilato del quadrato che la contiene, contorni in metri', () => {
  const a = areaZone([anelloElle]);
  vicino(a.centro.lng, centro.lng, 1e-9);
  vicino(a.centro.lat, centro.lat, 1e-9);
  vicino(a.raggio, 100, 0.1);
  assert.equal(a.contorni[0].length, ELLE.length);
  vicino(a.contorni[0][1][0], 100, 0.1);
});

test('più zone sommate: un solo quadrato per tutte, un contorno per ciascuna', () => {
  const quad = x => quadrato(x, 0, 100)[0];
  const a = areaZone([quad(-200), quad(200)]);
  assert.equal(a.contorni.length, 2);
  vicino(a.raggio, 250, 0.1);
  const r = elementi([feature({ fid: 1 }, quadrato(-200, 0, 10)), feature({ fid: 2 }, quadrato(0, 0, 10)), feature({ fid: 3 }, quadrato(200, 0, 10))],
    { ...a, chiave: fid });
  assert.deepEqual(r.map(e => e.chiave).sort(), ['zto:1', 'zto:3']);
});

test('cerchio: il contorno sta tutto a `raggio` dal centro', () => {
  for (const [x, y] of contornoCerchio(250)) vicino(Math.hypot(x, y), 250, 1e-9);
});

test('elementi col contorno: resta solo ciò che tocca la zona', () => {
  const contorni = [ELLE];
  const r = elementi([
    feature({ fid: 1 }, quadrato(-50, -50, 20)),   // dentro
    feature({ fid: 2 }, quadrato(60, 60, 20)),     // nel quadrante mancante
    feature({ fid: 3 }, quadrato(0, 0, 2000)),     // contiene la zona
    feature({ fid: 4 }, quadrato(60, 0, 20)),      // a cavallo del bordo
    feature({ fid: 5 }, [[-150, 50], [50, 50]].map(p => { const g = daMetri(p, centro); return [g.lng, g.lat]; }), 'LineString'), // attraversa senza vertici dentro
  ], { centro, raggio: 100, contorni, chiave: fid });
  assert.deepEqual(r.map(e => e.chiave).sort(), ['zto:1', 'zto:3', 'zto:4', 'zto:5']);
});

// --- cascata circoscrizione → quartiere → UPL ---
const q2 = (x0, x1) => [[x0, 0], [x1, 0], [x1, 1], [x0, 1], [x0, 0]];
const GRUPPI = {
  circoscrizioni: [{ nome: 'II', anello: q2(0, 4) }, { nome: 'III', anello: q2(4, 8) }],
  quartieri: [{ nome: 'Brancaccio', circoscrizione: 'II', anello: q2(0, 2) }, { nome: 'Oreto', circoscrizione: 'III', anello: q2(2, 8) }],
  upl: [
    { nome: 'Ciaculli', quartiere: 'Brancaccio', circoscrizione: 'II', anello: q2(0, 2) },
    { nome: 'Erasmo', quartiere: 'Oreto', circoscrizione: 'II', anello: q2(2, 4) }, // quartiere registrato in III, UPL in II
    { nome: 'Guadagna', quartiere: 'Oreto', circoscrizione: 'III', anello: q2(4, 8) },
  ],
};
const nomi = l => l.map(z => z.nome);

test('albero: circoscrizione, quartieri e UPL; ogni UPL compare una volta sola, sotto la sua circoscrizione', () => {
  const a = albero(GRUPPI);
  assert.deepEqual(a.map(c => c.zona.nome), ['II', 'III']);
  assert.deepEqual(a[0].quartieri.map(q => [q.zona.nome, nomi(q.upl)]), [['Brancaccio', ['Ciaculli']], ['Oreto', ['Erasmo']]]);
  assert.deepEqual(a[1].quartieri.map(q => [q.zona.nome, nomi(q.upl)]), [['Oreto', ['Guadagna']]]);
});

test('sagoma: le UPL spuntate; un quartiere o una circoscrizione completi usano il loro confine', () => {
  const anelli = (...n) => anelliScelti(GRUPPI, new Set(n));
  const [, erasmo] = GRUPPI.upl;
  assert.deepEqual(anelli('Erasmo'), [erasmo.anello]);
  assert.deepEqual(anelli('Ciaculli', 'Erasmo'), [GRUPPI.circoscrizioni[0].anello]);
  // Oreto è completo (le sue due UPL, in circoscrizioni diverse): confine del quartiere, più la circoscrizione III completa
  assert.deepEqual(anelli('Erasmo', 'Guadagna'), [GRUPPI.quartieri[1].anello, GRUPPI.circoscrizioni[1].anello]);
  assert.deepEqual(anelli(), []);
});

test('uplDaZona: le UPL della zona scelta nei filtri, al livello della chiave', () => {
  const u = (livello, chiave) => nomi(uplDaZona(GRUPPI, { livello, chiave }));
  assert.deepEqual(u('circ', 'II'), ['Ciaculli', 'Erasmo']);
  assert.deepEqual(u('quart', 'III|Oreto'), ['Guadagna']);
  assert.deepEqual(u('upl', 'II|Oreto|Erasmo'), ['Erasmo']);
  assert.deepEqual(u('', ''), []);
});

test('uplDaZona: ogni UPL dei filtri si ritrova nei confini veri', { skip: !existsSync(FILE_ZONE) }, () => {
  const veri = gruppiDaZone(JSON.parse(readFileSync(FILE_ZONE, 'utf8')));
  const gruppi = { upl: veri.find(g => g.id === 'upl').unita };
  for (const chiave of Object.keys(GERARCHIA.upl)) assert.equal(uplDaZona(gruppi, { livello: 'upl', chiave }).length, 1, chiave);
});

test('riquadro di cattura: si allarga quanto serve per non scendere sotto lo zoom dei dati', () => {
  assert.equal(latoPer(38.12, 250, 1200), 1200);
  const lato = latoPer(38.12, 9500, 1200);
  assert.ok(lato > 1200);
  assert.ok(zoomPer(38.12, 9500, lato) >= 12);
});

test('selettoriLegenda: tema per attributo, poi la legenda del modulo, poi le parti dello strato', () => {
  const legende = [{ selettore: '.legenda-prg', strati: ['prg'] }, { selettore: '.legenda-terre', strati: ['rilievo3d', 'elevazione'] }];
  assert.deepEqual(selettoriLegenda(['prg'], legende), ['[data-legenda-tema="prg"]', '.legenda-prg', '[data-legenda-strato="prg"]']);
  // il piano «terreno» raccoglie più strati: la legenda condivisa compare una volta sola
  assert.deepEqual(selettoriLegenda(['rilievo3d', 'elevazione'], legende).filter(s => s === '.legenda-terre'), ['.legenda-terre']);
});

test('azimutScena: la direzione guardata, in gradi dal nord come il bearing della mappa', () => {
  vicino(azimutScena(0), 0); // camera a sud: si guarda a nord
  vicino(azimutScena(-Math.PI / 2), 90); // camera a ovest: si guarda a est
  vicino(azimutScena(Math.PI / 2), -90);
});

test('pan: il contenuto segue il trascinamento, per ogni rotazione', () => {
  const zero = { x: 0, z: 0 };
  // camera a sud che guarda a nord: trascinando a destra il bersaglio va a ovest, in basso va a nord (z negativa)
  const destra = spostaBersaglio(zero, 0, Math.PI / 2, 10, 0, 2, 1000);
  vicino(destra.x, -20);
  vicino(destra.z, 0);
  const giu = spostaBersaglio(zero, 0, Math.PI / 2, 0, 10, 2, 1000);
  vicino(giu.x, 0);
  vicino(giu.z, -20);
  // girata di un quarto, la destra dello schermo è il nord (z negativa)
  const girata = spostaBersaglio(zero, Math.PI / 2, Math.PI / 2, 10, 0, 2, 1000);
  vicino(girata.x, 0);
  vicino(girata.z, 20);
});

test('pan: il bersaglio resta nel limite', () => {
  const p = spostaBersaglio({ x: 0, z: 0 }, 0, 1, -10000, 0, 1, 300);
  assert.equal(p.x, 300);
});

test('icone SDF: dentro il colore, sul bordo esterno l’alone, fuori trasparente', () => {
  const alfa = a => [255, 255, 255, a];
  const out = tingiSdf(Uint8Array.from([...alfa(255), ...alfa(170), ...alfa(0)]), [10, 20, 30], [255, 255, 255]);
  assert.deepEqual([...out.slice(0, 4)], [10, 20, 30, 255]);
  assert.deepEqual([...out.slice(4, 8)], [255, 255, 255, 255]);
  assert.equal(out[11], 0);
});

test('grappoli: il filtro si riconosce anche combinato, quello dei punti singoli no', () => {
  assert.equal(eGrappolo(['has', 'point_count']), true);
  assert.equal(eGrappolo(['all', ['has', 'point_count'], ['==', ['get', 'a'], 1]]), true);
  assert.equal(eGrappolo(['!', ['has', 'point_count']]), false);
  assert.equal(eGrappolo(['all', ['!', ['has', 'point_count']]]), false);
  assert.equal(eGrappolo(undefined), false);
});

test('espressione step: il valore della soglia raggiunta, o la costante', () => {
  const r = ['step', ['get', 'point_count'], 12, 10, 16, 50, 21];
  assert.equal(valoreStep(r, 3), 12);
  assert.equal(valoreStep(r, 10), 16);
  assert.equal(valoreStep(r, 500), 21);
  assert.equal(valoreStep('#fff', 3), '#fff');
});

test('grappoli: restano solo i figli dentro l’area; con uno solo resta quello', () => {
  const foglia = x => ({ x });
  const dentro = n => n.x > 0;
  const nodo = { x: -1, figli: [foglia(1), { x: 0, figli: [foglia(-2), foglia(2)] }, foglia(-3)] };
  assert.deepEqual(potaSpilli(nodo, dentro), { x: -1, figli: [{ x: 1 }, { x: 2 }] });
  assert.deepEqual(potaSpilli({ x: 5, figli: [foglia(1), foglia(-1)] }, dentro), { x: 1 });
  assert.equal(potaSpilli({ x: 5, figli: [foglia(-1)] }, dentro), null);
});

test('quote: i piani a terra stanno a zero e gli altri si ricompattano sopra il suolo', () => {
  assert.deepEqual(quote([{}, {}, {}], 10, 1), { y: [0, 10, 20], mezzeria: 10 });
  assert.deepEqual(quote([{}, { aTerra: true }, {}], 10, 1), { y: [10, 0, 20], mezzeria: 10 });
  assert.deepEqual(quote([{ aTerra: true }, { aTerra: true }], 10, 1), { y: [0, 0], mezzeria: 0 });
  assert.deepEqual(quote([], 10, 1), { y: [], mezzeria: 0 });
  assert.deepEqual(quote([{}, { alto: true }], 10, 2), { y: [0, 30], mezzeria: 10 });
  assert.deepEqual(quote([{ aTerra: true, alto: true }, {}], 10, 1), { y: [0, 10], mezzeria: 5 });
});

test('ordineDischi: alla stessa quota vince il piano disegnato per ultimo', () => {
  const dischi = [{ id: 'sotto', y: 0 }, { id: 'sopra', y: 0 }];
  assert.deepEqual(ordineDischi(dischi, 100, -1).map(d => d.id), ['sopra', 'sotto']);
});

const AREA = { largo: 1000, alto: 600, sinistra: 0, destra: 0, sopra: 0, sotto: 0, w: 190, h: 50, distacco: 8 };
const ancora = (id, y) => ({ id, sx: [400, y], dx: [600, y] });
const senzaSovrapposte = (v, h) => ['sx', 'dx'].every(l => v.filter(e => e.lato === l).map(e => e.y).sort((a, b) => a - b).every((y, i, t) => !i || y - t[i - 1] >= h));

test('etichette: lati alternati nell’ordine della pila, scheda centrata sull’ancora', () => {
  const v = disponiEtichette([ancora('a', 100), ancora('b', 200), ancora('c', 300)], AREA);
  assert.deepEqual(v.map(e => [e.id, e.lato]), [['a', 'sx'], ['b', 'dx'], ['c', 'sx']]);
  assert.deepEqual([v[0].x, v[0].y, v[0].da, v[0].a], [0, 75, [190, 100], [400, 100]]);
  assert.deepEqual([v[1].x, v[1].da, v[1].a], [810, [810, 200], [600, 200]]);
});

test('etichette: alla stessa quota non si sovrappongono e restano dentro', () => {
  const v = disponiEtichette(['a', 'b', 'c', 'd', 'e', 'f'].map(id => ancora(id, 590)), AREA);
  assert.ok(senzaSovrapposte(v, 58));
  assert.ok(v.every(e => e.y >= 0 && e.y + 50 <= 600));
});

test('etichette: se il lato è pieno si stringono ma restano dentro', () => {
  const v = disponiEtichette(Array.from({ length: 30 }, (_, i) => ancora(String(i), 300)), AREA);
  assert.equal(v.length, 30);
  assert.ok(v.every(e => e.y >= 0 && e.y + 50 <= 600));
});

test('etichette: niente se manca spazio ai lati o il disco è fuori schermo', () => {
  assert.deepEqual(disponiEtichette([ancora('a', 100)], { ...AREA, largo: 700, sinistra: 280 }), []);
  assert.deepEqual(disponiEtichette([ancora('a', -500)], AREA), []);
});

test('cornice delle etichette: la pila si sposta e si stringe fra le due colonne', () => {
  const v = corniceEtichette({ largo: 1100, sinistra: 280, destra: 8, w: 190, diametro: 500 });
  assert.equal(v.dx, 136);
  assert.equal(v.ok, true);
  vicino(v.zoom, 416 / 500, 1e-9);
  assert.equal(corniceEtichette({ largo: 2000, sinistra: 8, destra: 8, w: 190, diametro: 500 }).zoom, 1);
  assert.deepEqual(corniceEtichette({ largo: 700, sinistra: 280, destra: 8, w: 190, diametro: 500 }), { dx: 0, zoom: 1, ok: false });
  // c'è spazio per le schede ma non per la pila, nemmeno a metà misura: niente schede
  assert.equal(corniceEtichette({ largo: 900, sinistra: 280, destra: 8, w: 190, diametro: 500 }).ok, false);
});
