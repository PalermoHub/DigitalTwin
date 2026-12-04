import test from 'node:test';
import assert from 'node:assert/strict';

import { posizioniIniziali, disponi3D, proietta, colpisce } from '../../js/flussi/grafo3d.js';

test('posizioniIniziali: un punto per nodo, tutti dentro la sfera e vicini alla loro categoria', () => {
  const nodi = [
    { id: 'e', categoria: 'centro' },
    { id: 'f:a', categoria: 'fonti' },
    { id: 'f:b', categoria: 'fonti' },
    { id: 't:x', categoria: 'temi' },
  ];
  const pos = posizioniIniziali(nodi);
  assert.equal(pos.length, 4);
  for (const p of pos) assert.ok(Math.hypot(p.x, p.y, p.z) < 2.5);
  assert.ok(pos[1].x < 0.5 && pos[2].x < 0.5, 'le fonti stanno a sinistra');
  assert.ok(pos[3].x > 0.5, 'i temi stanno a destra');
});

test('disponi3D: posizioni finite, distinte e dentro il raggio normalizzato', () => {
  const nodi = [
    { id: 'e', categoria: 'centro' },
    { id: 'f:a', categoria: 'fonti' },
    { id: 'f:b', categoria: 'fonti' },
    { id: 't:x', categoria: 'temi' },
    { id: 't:y', categoria: 'temi' },
  ];
  const archi = [
    { da: 'f:a', a: 'e', peso: 10 },
    { da: 'f:b', a: 'e', peso: 3 },
    { da: 'e', a: 't:x', peso: 7 },
    { da: 'e', a: 't:y', peso: 2 },
  ];
  const pos = disponi3D(nodi, archi);
  assert.equal(pos.size, 5);
  const punti = [...pos.values()];
  for (const p of punti) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
    assert.ok(Math.hypot(p.x, p.y, p.z) <= 1.16 + 1e-9);
  }
  assert.ok(new Set(punti.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`)).size > 3);
  // l'ordine dei nodi non conta
  const inverso = disponi3D([...nodi].reverse(), archi);
  assert.ok([...inverso.values()].every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)));
});

test('disponi3D: un collegamento senza peso non produce NaN', () => {
  const pos = disponi3D(
    [{ id: 'e', categoria: 'centro' }, { id: 'f:a', categoria: 'fonti' }],
    [{ da: 'f:a', a: 'e', n: 4 }],
  );
  for (const p of pos.values()) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
});

test('proietta: il centro resta al centro, la prospettiva rimpicciolisce chi è più lontano', () => {
  const camera = { yaw: 0, pitch: 0, zoom: 1, distanza: 3 };
  const centro = proietta({ x: 0, y: 0, z: 0 }, camera, 1000, 600);
  assert.equal(Math.round(centro.x), 500);
  assert.equal(Math.round(centro.y), 300);
  const vicino = proietta({ x: 0, y: 0, z: -1 }, camera, 1000, 600);
  const lontano = proietta({ x: 0, y: 0, z: 1 }, camera, 1000, 600);
  assert.ok(vicino.f > centro.f && centro.f > lontano.f);
});

test('proietta: ruotando, un punto sull\'asse x si sposta', () => {
  const p = { x: 1, y: 0, z: 0 };
  const dritto = proietta(p, { yaw: 0, pitch: 0, zoom: 1, distanza: 3 }, 1000, 600);
  const ruotato = proietta(p, { yaw: Math.PI / 2, pitch: 0, zoom: 1, distanza: 3 }, 1000, 600);
  assert.ok(Math.abs(dritto.x - ruotato.x) > 10);
});

test('colpisce: l\'etichetta è cliccabile come il punto', () => {
  const etichette = [
    { id: 'a', x: 10, y: 20, w: 80, h: 16 },
    { id: 'b', x: 100, y: 20, w: 40, h: 16 },
  ];
  assert.equal(colpisce(etichette, 11, 21), 'a');
  assert.equal(colpisce(etichette, 50, 28), 'a');
  assert.equal(colpisce(etichette, 89, 35), 'a');
  assert.equal(colpisce(etichette, 101, 21), 'b');
  assert.equal(colpisce(etichette, 141, 21), null);
  assert.equal(colpisce(etichette, 50, 10), null);
});

test('disponi3D: i nodi fissi non si muovono e i nuovi nascono vicino al loro padre', async () => {
  const { disponi3D } = await import('../../js/flussi/grafo3d.js');
  const nodi = [{ id: 'e' }, { id: 't' }];
  const archi = [{ da: 'e', a: 't', peso: 1 }];
  const prima = disponi3D(nodi, archi);
  const dopo = disponi3D([...nodi, { id: 'f1' }, { id: 'f2' }], [...archi, { da: 't', a: 'f1', peso: 1 }, { da: 't', a: 'f2', peso: 1 }], { fissi: prima });
  assert.deepEqual(dopo.get('e'), prima.get('e'));
  assert.deepEqual(dopo.get('t'), prima.get('t'));
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  assert.ok(d(dopo.get('f1'), dopo.get('t')) < 0.5);
  assert.ok(d(dopo.get('f1'), dopo.get('f2')) > 0.1);
});
