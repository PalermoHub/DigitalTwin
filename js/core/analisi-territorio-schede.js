// «Analizza il territorio»: una scheda per ogni strato acceso, dai numeri precalcolati della zona
// (dati/territorio/zone-statistiche.json). I modelli sono dati semplici (si provano senza DOM);
// `disegnaScheda` li trasforma in elementi. Un nuovo strato = una voce in STRATI_ANALISI e nello script
// scripts/zone_statistiche.py.
import { t, tl, localeIntl } from './i18n.js';
import { famigliaUso, coloreValore } from './etichette-campi.js';

const COLORE_BARRE = '#3a7ca5';
const COLORE_SCONOSCIUTO = '#bdc3c7';

const riga = (chiave, valore, unita = '') => ({ etichetta: t(`analisi.riga.${chiave}`), valore, unita });

function puntuale(id) {
  return { attivoSe: [id], titolo: () => t(`analisi.strato.${id}`), modello: dati => ({ righe: [riga('elementi', dati.n)], grafico: null }) };
}

function popolazione(dati) {
  const righe = [riga('residenti', dati.res23), riga('stranieri', dati.str23)];
  if (dati.res21) righe.push(riga('variazione', Math.round(((dati.res23 - dati.res21) / dati.res21) * 100), '%'));
  return {
    righe,
    grafico: { tipo: 'barre', voci: [['2011', dati.p11], ['2021', dati.res21], ['2023', dati.res23]].map(([etichetta, valore]) => ({ etichetta, chiave: etichetta, valore: Math.round(valore), colore: COLORE_BARRE })) },
  };
}

function scuole(dati) {
  const voci = Object.entries(dati.tipi).sort((a, b) => b[1] - a[1]).map(([tipo, n]) => ({ etichetta: tl(tipo), chiave: tipo, valore: n, colore: COLORE_BARRE }));
  return { righe: [riga('scuole', dati.n)], grafico: voci.length ? { tipo: 'barre', voci } : null };
}

// Gli usi (codici OBM) si raggruppano per famiglia; senza codice o «sconosciuto» vanno insieme.
function edifici(dati) {
  const per = new Map();
  for (const [codice, n] of Object.entries(dati.usi)) {
    const famiglia = famigliaUso(codice) ?? 'UNK';
    per.set(famiglia, (per.get(famiglia) ?? 0) + n);
  }
  const voci = [...per].sort((a, b) => b[1] - a[1]).map(([famiglia, n]) => ({
    etichetta: t(`edificio.uso.${famiglia}`), chiave: famiglia, valore: n, colore: coloreValore('occupancy', famiglia) ?? COLORE_SCONOSCIUTO,
  }));
  return {
    righe: [riga('edifici', dati.n), riga('superficie', Math.round(dati.area_mq)), riga('volume', Math.round(dati.volume_mc))],
    grafico: voci.length ? { tipo: 'ciambella', voci } : null,
  };
}

// Ordine = ordine delle schede nel pannello. `attivoSe`: id dei layer che, se acceso uno qualsiasi, mostrano la scheda.
export const STRATI_ANALISI = {
  popolazione: { attivoSe: ['coropletico', 'trend-popolazione'], titolo: () => t('analisi.strato.popolazione'), modello: popolazione },
  scuole: { attivoSe: ['scuole'], titolo: () => t('analisi.strato.scuole'), modello: scuole },
  edifici: { attivoSe: ['edificato', 'edifici3d'], titolo: () => t('analisi.strato.edifici'), modello: edifici },
  monumenti: puntuale('monumenti'),
  fontanelle: puntuale('fontanelle'),
  colonnine: puntuale('colonnine'),
  alberi: puntuale('alberi'),
  'pronto-soccorso': puntuale('pronto-soccorso'),
};

// Schede da mostrare: strati accesi con dati nella zona. Uno strato acceso ma assente dal file (nuovo, non ancora calcolato) si salta.
export function schedeAttive(zona, attivi) {
  const schede = [];
  for (const [id, strato] of Object.entries(STRATI_ANALISI)) {
    if (!zona?.[id] || !strato.attivoSe.some(a => attivi.has(a))) continue;
    schede.push({ id, titolo: strato.titolo(), ...strato.modello(zona[id]) });
  }
  return schede;
}

const fmt = n => Math.round(n).toLocaleString(localeIntl());

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = testo;
  return e;
}

function grafico(g) {
  const totale = g.voci.reduce((s, v) => s + v.valore, 0) || 1;
  if (g.tipo === 'ciambella') {
    let da = 0;
    const tratti = g.voci.map(v => { const a = da; da += (v.valore / totale) * 100; return `${v.colore} ${a}% ${da}%`; });
    const box = el('div', 'analisi-ciambella');
    const anello = el('div', 'analisi-ciambella-anello');
    anello.style.background = `conic-gradient(${tratti.join(',')})`;
    const legenda = el('ul', 'analisi-legenda');
    for (const v of g.voci) {
      const li = el('li');
      const punto = el('span', 'analisi-punto');
      punto.style.background = v.colore;
      li.append(punto, `${v.etichetta}: ${fmt(v.valore)} (${Math.round((v.valore / totale) * 100)}%)`);
      legenda.append(li);
    }
    box.append(anello, legenda);
    return box;
  }
  const massimo = Math.max(...g.voci.map(v => v.valore), 1);
  const box = el('div', 'analisi-barre');
  for (const v of g.voci) {
    const r = el('div', 'analisi-barra');
    const piena = el('span', 'analisi-barra-piena');
    piena.style.width = `${(v.valore / massimo) * 100}%`;
    piena.style.background = v.colore;
    r.append(el('span', 'analisi-barra-et', v.etichetta), piena, el('span', 'analisi-barra-val', fmt(v.valore)));
    box.append(r);
  }
  return box;
}

export function disegnaScheda(s) {
  const sezione = el('section', 'analisi-scheda');
  sezione.dataset.strato = s.id;
  sezione.append(el('h4', 'analisi-scheda-titolo', s.titolo));
  const dl = el('dl', 'analisi-righe');
  for (const r of s.righe) dl.append(el('dt', null, r.etichetta), el('dd', null, `${fmt(r.valore)}${r.unita}`));
  sezione.append(dl);
  if (s.grafico) sezione.append(grafico(s.grafico));
  return sezione;
}
