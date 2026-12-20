import test from 'node:test';
import assert from 'node:assert/strict';
import { gruppiStrati } from '../../js/core/strati-3d-modello.js';

const L = (id, extra = {}) => ({ id, type: 'fill', source: 'src-' + id.split('-')[0], ...extra });
const nascosto = { layout: { visibility: 'none' } };
const eBase = id => id.startsWith('base-') || id === 'water';

const STILE = [
  { id: 'base-osm', type: 'raster', source: 'osm', ...nascosto },
  L('water', { source: 'openmaptiles' }),
  L('catasto'), L('catasto-hit'), L('catasto-evidenza'),
  L('prg-zto'), L('prg-hit'),
  L('isole', nascosto),
  L('rndt-1', { source: 'rndt-x' }),
  L('edifici'),
];
const STRATI = [
  { id: 'catasto', etichetta: 'Catasto', layers: ['catasto'] },
  { id: 'prg', etichetta: 'PRG', layers: ['prg-zto'] },
  { id: 'isole', etichetta: 'Isole', layers: ['isole'] },
  { id: 'edificato', etichetta: 'Edificato', layers: ['edifici'] },
];

test('gruppiStrati: base in fondo, poi gli strati accesi nell\'ordine di disegno, poi gli altri layer', () => {
  const accesi = new Set(['edificato', 'catasto', 'prg', 'isole']);
  const g = gruppiStrati(STILE, STRATI, id => accesi.has(id), eBase);
  assert.deepEqual(g.map(x => x.id), ['base', 'catasto', 'prg', 'altri', 'edificato']);
  assert.deepEqual(g[0].layers, ['water']); // la base raster nascosta non conta
  assert.deepEqual(g.find(x => x.id === 'altri').layers, ['rndt-1']); // i layer di servizio dei moduli (hit, evidenza) no
});

test('gruppiStrati: uno strato acceso ma con i layer nascosti (o spento) non fa piano', () => {
  const g = gruppiStrati(STILE, STRATI, id => id === 'isole', eBase);
  assert.deepEqual(g.map(x => x.id), ['base', 'altri']);
});

test('unisciTerreno: rilievo ed elevazione in un solo piano, in fondo', async () => {
  const { unisciTerreno } = await import('../../js/core/strati-3d-modello.js');
  const g = unisciTerreno([{ id: 'base', base: true, layers: ['b'] }, { id: 'catasto', layers: ['c'] }, { id: 'rilievo3d', layers: ['h'] }, { id: 'elevazione', layers: ['e'] }]);
  assert.deepEqual(g.map(x => x.id), ['terreno', 'base', 'catasto']);
  assert.deepEqual(g[0].layers, ['h', 'e']);
  assert.deepEqual(unisciTerreno([{ id: 'catasto', layers: ['c'] }]).map(x => x.id), ['catasto']);
});

test('terreno: quota Terrarium', async () => {
  const { quotaTerrarium } = await import('../../js/core/strati-3d-terreno.js');
  assert.equal(quotaTerrarium(128, 0, 0), 0);
  assert.equal(quotaTerrarium(130, 88, 128), 600.5);
});

test('etichettaFeature: catasto, campi noti con dettaglio, ripieghi', async () => {
  const { etichettaFeature } = await import('../../js/core/strati-3d-modello.js');
  assert.deepEqual(etichettaFeature({ Foglio: 54, Paricella: '312', fid: 9 }), { foglio: '54', particella: '312' });
  assert.deepEqual(etichettaFeature({ ZTO: 'B2', DESCRIZION: 'Zona residenziale', fid: 1 }), { titolo: 'B2', sotto: 'Zona residenziale' });
  assert.deepEqual(etichettaFeature({ fid: 3, colore: 'rosso' }), { titolo: 'rosso', sotto: '' });
  assert.deepEqual(etichettaFeature({ fid: 3, pop21: 1250 }), { titolo: `pop21: ${(1250).toLocaleString()}`, sotto: '' });
  assert.equal(etichettaFeature({ fid: 3 }), null);
  assert.deepEqual(etichettaFeature({ circoscriz: 'III', area: 5 }), { titolo: 'Circoscrizione III', sotto: '' });
});

test('layerDaInterrogare: i layer di servizio degli strati disegnati come immagini', async () => {
  const { layerDaInterrogare } = await import('../../js/core/strati-3d-modello.js');
  assert.deepEqual(layerDaInterrogare({ id: 'prg', layers: ['prg-zto', 'prg-ppe'] }), ['prg-zto', 'prg-ppe', 'prg-zto-hit', 'prg-ns-hit', 'prg-cs-hit']);
  assert.deepEqual(layerDaInterrogare({ id: 'terreno', strati: ['rilievo3d', 'elevazione'], layers: ['h', 'e'] }), ['h', 'e', 'griglia-hit']);
  assert.deepEqual(layerDaInterrogare({ id: 'altri', layers: ['x'] }), ['x']);
});

test('movimento continuo: tasti, joystick, accelerazione morbida', async () => {
  const { assiDaTasti, sommaAssi, avvicina, assiJoystick, tastoDiMoto } = await import('../../js/core/strati-3d-modello.js');
  assert.deepEqual(assiDaTasti(new Set(['KeyW', 'KeyD'])), { avanti: 1, lato: 0, gira: -1, inclina: 0, zoom: 0 });
  assert.deepEqual(assiDaTasti(new Set(['KeyW', 'ArrowDown'])).avanti, 0);              // opposti si annullano
  assert.deepEqual(assiDaTasti(new Set(['ArrowUp']), true), { avanti: 0, lato: 0, gira: 0, inclina: 1, zoom: 0 }); // Maiusc: inclina
  assert.ok(tastoDiMoto('KeyQ') && !tastoDiMoto('KeyZ'));
  assert.deepEqual(sommaAssi({ avanti: 1 }, { avanti: 0.7, zoom: -0.4 }), { avanti: 1, lato: 0, gira: 0, inclina: 0, zoom: -0.4 });
  // la velocità sale con continuità, senza superare lo scopo, e torna a zero
  const vel = { avanti: 0, lato: 0, gira: 0, inclina: 0, zoom: 0 };
  const v = [];
  for (let i = 0; i < 30; i++) v.push(avvicina(vel, { avanti: 1 }, 1 / 60).avanti);
  assert.ok(v.every((x, i) => i === 0 || x > v[i - 1]) && v.at(-1) < 1 && v.at(-1) > 0.9);
  for (let i = 0; i < 200; i++) avvicina(vel, {}, 1 / 60);
  assert.equal(vel.avanti, 0);
  // joystick: zona morta, pieno sul bordo, su = avanti
  assert.deepEqual(assiJoystick(2, 2, 40), { avanti: 0, lato: 0 });
  const pieno = assiJoystick(0, -40, 40);
  assert.ok(Math.abs(pieno.avanti - 1) < 1e-9 && Math.abs(pieno.lato) < 1e-9);
  assert.ok(assiJoystick(20, 0, 40).lato < 0.5); // curva: a metà corsa meno di metà velocità
});
