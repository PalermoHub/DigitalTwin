// Terre bruciate: regole dell'art. 10 (L. 353/2000), statistiche per i grafici, scheda e geometria delle colonne.
import test from 'node:test';
import assert from 'node:assert/strict';
import { anniBruciati, concentrazione, intero, nomeFoglio, scadenza, scomponi, stato, statistiche } from '../../js/layers/terre-bruciate-regole.js';
import { divieti, titoloParticella, voceTerreBruciate } from '../../js/layers/scheda-terre-bruciate.js';
import { colonne } from '../../js/layers/terre-bruciate-grafici.js';

const incendi = {
  1: { id: 100, anno: 2016, data: '2016-06-16', localita: 'Monte Pellegrino', ha: 495 },
  2: { id: 101, anno: 2012, data: null, localita: ' ', ha: 3 },
  3: { id: 102, anno: 2024, data: '2024-08-01', localita: 'Bellolampo', ha: 10 },
};

test('la scadenza parte dalla data dell’incendio; senza data dal 31 dicembre', () => {
  assert.equal(scadenza(incendi[1], 10), '2026-06-16');
  assert.equal(scadenza(incendi[2], 15), '2027-12-31');
  assert.equal(scadenza({ anno: 2016, data: '2016-02-29' }, 10), '2026-03-01'); // 29 febbraio: come Date.UTC (e come scripts/terre_bruciate.py)
});

test('dopo 10 anni resta la sola destinazione, dopo 15 scade', () => {
  const voci = [[1, 100, 50, 0]];
  assert.equal(stato(voci, incendi, '2026-06-16'), 'edificazione');
  assert.equal(stato(voci, incendi, '2026-06-17'), 'destinazione');
  assert.equal(stato(voci, incendi, '2031-06-17'), 'scaduto');
  assert.equal(stato(voci, incendi, '2016-06-15'), null);
});

test('vale l’incendio più recente; il contatto di bordo vincola come gli altri', () => {
  assert.equal(stato([[1, 100, 50, 0], [3, 5, 0.1, 1]], incendi, '2030-01-01'), 'edificazione');
  assert.deepEqual(anniBruciati([[1, 1, 1, 0], [2, 1, 1, 0], [3, 1, 1, 0]], incendi, '2025-01-01'), [2012, 2016, 2024]);
});

test('riferimento e nome del foglio', () => {
  assert.deepEqual(scomponi('G273_000100.1019'), { foglio: '000100', particella: '1019' });
  assert.equal(nomeFoglio('0030D0'), '30 allegato D');
  assert.equal(nomeFoglio('000100'), '1');
  assert.equal(intero('2026-12-15'), 20261215);
});

const dati = {
  incendi,
  particelle: {
    'G273_000100.1': { mq: 20000, bruciati: 10000, incendi: [[3, 10000, 50, 0]] }, // 2024: edificazione
    'G273_000100.2': { mq: 5000, bruciati: 5000, incendi: [[1, 5000, 100, 0], [3, 5000, 100, 0]] }, // 2016 + 2024
    'G273_000100.3': { mq: 4000, bruciati: 4000, incendi: [[2, 4000, 100, 0]] }, // 2012 senza data: fino al 2027 (destinazione)
  },
};

test('statistiche: ettari per stato, ricorrenza, anni e scadenze tornano con i totali', () => {
  const st = statistiche(dati, '2026-12-15');
  assert.equal(st.perStato.edificazione.particelle, 2);
  assert.equal(st.perStato.destinazione.particelle, 1);
  assert.ok(Math.abs(st.perStato.edificazione.ettari - 1.5) < 1e-9);
  assert.deepEqual(st.ricorrenza.map(v => +v.toFixed(2)), [1.4, 0.5, 0, 0]);
  const somma = Object.values(st.perStato).reduce((a, s) => a + s.ettari, 0);
  assert.ok(Math.abs(somma - st.ricorrenza.reduce((a, v) => a + v, 0)) < 1e-9); // stesse particelle, stessi ettari
  assert.deepEqual(st.scadenze.map(s => s.anno), [2034]); // 2024 + 10
  assert.deepEqual(st.perAnno.map(a => a.anno), [2012, 2016, 2024]);
  assert.equal(st.mesi[7], 1); // un incendio datato ad agosto (quello del 2016 è di giugno, quello del 2012 non ha data)
  assert.equal(st.mesi[5], 1);
});

test('scheda: stato, divieti con scadenza e un incendio per riga', () => {
  const v = voceTerreBruciate('G273_000100.2', dati, '2026-12-15');
  assert.equal(v.chiave, 'terrebruciate:G273_000100.2');
  assert.equal(v.badge, 'Divieto di edificazione');
  assert.equal(v.accordion.elementi.length, 2);
  assert.match(v.fonte, /Non è una certificazione/);
  assert.match(v.fonte, /70,8%/);
  const d = divieti(dati.particelle['G273_000100.2'].incendi, incendi, '2026-12-15');
  assert.equal(d.find(x => x.vincolo.id === 'edificazione').fine, '2034-08-01');
  assert.equal(d.find(x => x.vincolo.id === 'sottobosco').valido, true);
  assert.equal(voceTerreBruciate('G273_nonesiste.1', dati, '2026-12-15'), null);
  assert.equal(titoloParticella('G273_000100.2'), 'Particella 2, foglio 1');
});

test('colonne: altezza proporzionale, la più alta occupa tutto lo spazio', () => {
  const c = colonne([0, 5, 10], { l: 100, h: 100, m: { s: 0, d: 0, t: 10, b: 10 } });
  assert.equal(c[2].altezza, 80);
  assert.equal(c[1].altezza, 40);
  assert.equal(c[0].altezza, 0);
  assert.equal(colonne([0, 0]).every(x => x.altezza === 0), true); // nessun valore: niente NaN
});

test('concentrazione: un solo incendio enorme fa quasi tutti gli ettari; incendi uguali seguono la diagonale', () => {
  const c = concentrazione([900, 50, 50]);
  assert.equal(c.n, 3);
  assert.equal(c.quote[0], 90); // l'1% più esteso = 1 incendio su 3 = 90%
  assert.equal(c.curva.at(-1), 100);
  const uguali = concentrazione(Array(100).fill(5));
  assert.equal(uguali.quote[2], 10); // il 10% degli incendi fa il 10% degli ettari
  assert.deepEqual(concentrazione([]).curva.every(v => v === 0), true);
});

test('statistiche: scadenza della destinazione d’uso e curva di concentrazione', () => {
  const st = statistiche(dati, '2026-12-15');
  assert.deepEqual(st.scadenzeDestinazione.map(s => s.anno), [2027, 2039]); // particella 3 (2012 senza data) e particelle del 2024
  assert.equal(st.concentrazione.n, 3); // tre incendi toccano particelle
});
