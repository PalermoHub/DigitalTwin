// Fascicolo-flusso di un edificio: fonti → edificio → temi, con il livello di affidabilità.
// I dati stanno in dati/grafo/flussi/ (un blocco per fid % blocchi, più meta.json).
import { disponi, nastro } from './sankey.js';
import { creaGrafo3D } from './grafo3d.js';

const BASE = 'dati/grafo/flussi/';
const SEZIONI = 'dati/popolazione/sezioni_indicatori.compatto.json';

const ETICHETTA_FONTE = {
  ctc: 'CTC volumetrie', dasim: 'Stima abitanti', istat: 'ISTAT sezioni', sit: 'Catasto',
  prg: 'PRG 2004', omi: 'OMI 2026', civici: 'Civici', comune: 'Comune', mef: 'MEF',
  peba: 'PEBA', walkably: 'Walkably', nessuna: 'Nessuna fonte',
};

// Colori delle fonti: distinguono i nastri, non hanno altro significato.
const COLORE_FONTE = {
  ctc: '#8a6d4a', dasim: '#d98324', istat: '#2f6fd6', sit: '#7a52c7', prg: '#178a63',
  omi: '#b8478f', civici: '#0e8a9e', comune: '#d6283c', mef: '#b5651d', peba: '#16a085',
  walkably: '#8a7a2f', nessuna: '#9aa3ad',
};

const COLORE_TEMA = {
  edificio: '#4b5563', identita: '#d6283c', funzioni: '#e08600', abitanti: '#2f6fd6',
  proprieta: '#b5651d', accessibilita: '#16a085', urbanistica: '#7a52c7', mercato: '#b8478f',
  ambiente: '#178a63', nonnoto: '#8b8478',
};

const TRATTEGGIO = { certa: '', probabile: '7 3', stima: '2 3', zona: '11 4', assente: '3 5' };

const ETICHETTA_CORTA = {
  ctc: 'CTC', dasim: 'Abitanti stimati', istat: 'ISTAT', sit: 'Catasto', prg: 'PRG',
  omi: 'OMI', civici: 'Civici', comune: 'Comune', mef: 'MEF', peba: 'PEBA',
  walkably: 'Walkably', nessuna: 'Nessuna fonte',
};
const TEMA_CORTO = {
  edificio: 'Forma e uso', identita: 'Identità', funzioni: 'Cosa ospita', abitanti: 'Abitanti',
  proprieta: 'Proprietà', accessibilita: 'Accessibilità', urbanistica: 'Urbanistica',
  mercato: 'Mercato', ambiente: 'Ambiente', nonnoto: 'Non noto',
};

const stato = {
  meta: null,
  insieme: null,
  sezioni: new Map(),
  indice: null,
  bloccoNum: null,
  blocco: null,
  modo: 'insieme', // 'insieme' (città) | 'edificio'
  fid: null,
  record: null,
  attr: null,
  gruppi: null,
  scelto: null,
  vista: '3d', // '3d' | 'sankey'
  elenco: false,
  accese: new Set(['fonti', 'temi', 'centro']),
  movimento: !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches),
  grafo3d: null,
};

const $ = (s, radice = document) => radice.querySelector(s);
const crea = (tag, classe, testo) => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo !== undefined && testo !== null) e.textContent = testo;
  return e;
};
const svg = (tag, attributi = {}) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attributi).forEach(([k, v]) => e.setAttribute(k, String(v)));
  return e;
};

const numero = (v, cifre = 0) => (v == null || v === '' || Number.isNaN(Number(v)) ? '—'
  : Number(v).toLocaleString('it-IT', { minimumFractionDigits: cifre, maximumFractionDigits: cifre }));
const metri = (v) => `${numero(v, 1)} m`;
const quadri = (v) => `${numero(v, 0)} m²`;
const normalizza = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toUpperCase().replace(/\s+/g, ' ').trim();

/* ---------------------------------------------------------------- caricamento */

async function caricaMeta() {
  const r = await fetch(`${BASE}meta.json`);
  if (!r.ok) throw new Error(`meta.json: ${r.status}`);
  stato.meta = await r.json();
}

async function caricaInsieme() {
  const r = await fetch(`${BASE}insieme.json`);
  if (!r.ok) throw new Error(`insieme.json: ${r.status}`);
  stato.insieme = await r.json();
}

async function caricaSezioni() {
  try {
    const r = await fetch(SEZIONI);
    if (!r.ok) return;
    const d = await r.json();
    d.SEZ21_ID.forEach((id, i) => {
      const somma = (campi) => campi.reduce((s, c) => s + (Number(d[c][i]) || 0), 0);
      stato.sezioni.set(String(id), {
        P1: d.P1[i],
        Area: d.Area[i],
        sotto15: somma(['P30', 'P31', 'P32', 'P67', 'P68', 'P69']),
        sopra64: somma(['P43', 'P44', 'P45', 'P80', 'P81', 'P82']),
      });
    });
  } catch { /* gli indicatori di sezione sono un di più: la pagina funziona lo stesso */ }
}

async function caricaIndice() {
  if (stato.indice) return stato.indice;
  const r = await fetch(`${BASE}indice.json`);
  if (!r.ok) throw new Error(`indice.json: ${r.status}`);
  stato.indice = await r.json();
  return stato.indice;
}

async function caricaBlocco(n) {
  if (stato.bloccoNum === n) return stato.blocco;
  const r = await fetch(`${BASE}${n}.json`);
  if (!r.ok) throw new Error(`blocco ${n}: ${r.status}`);
  stato.blocco = await r.json();
  stato.bloccoNum = n;
  return stato.blocco;
}

/* ---------------------------------------------------------------- modello */

function decodificaMotivo(codice) {
  if (!codice) return '';
  const [chiave, ...resto] = String(codice).split(':');
  const base = stato.meta?.motivi?.[chiave];
  if (!base) return String(codice);
  if (['pa', 'zto', 'netto', 'vincolo'].includes(chiave)) return base.replace('{pct}', resto[0] ?? '');
  if (chiave === 'civico') return base.replace('{m}', resto[0] ?? '');
  if (chiave === 'insieme') return base.replace('{n}', resto[0] ?? '');
  if (chiave === 'abbinamento') return base.replace('{valore}', resto.join(':'));
  return base;
}

function modello() {
  const rec = stato.record;
  const meta = stato.meta;
  const attr = [{ tema: 'edificio', eid: 'self:tech', affid: 'certa', motivo: '', fonte: 'ctc' }];
  if (rec.ps != null) {
    attr.push({ tema: 'abitanti', eid: 'self:pop', affid: 'stima', motivo: meta.motivi.stima, fonte: 'dasim' });
  }
  for (const a of rec.attr) {
    attr.push({
      tema: meta.ordine_temi[a[0]],
      eid: a[1],
      affid: meta.ordine_affidabilita[a[2]],
      motivo: decodificaMotivo(a[3]),
      fonte: meta.ordine_fonti[a[4]],
      condivisa: a[5] || 0,
    });
  }
  attr.push({ tema: 'nonnoto', eid: 'nonnoto', affid: 'assente', motivo: '', fonte: 'nessuna' });
  return attr;
}

function raggruppa(attr) {
  const gruppi = new Map();
  for (const a of attr) {
    const chiave = `${a.fonte}|${a.tema}|${a.affid}`;
    let g = gruppi.get(chiave);
    if (!g) {
      g = { fonte: a.fonte, tema: a.tema, affid: a.affid, righe: [] };
      gruppi.set(chiave, g);
    }
    g.righe.push(a);
  }
  return [...gruppi.values()];
}

const conta = (g) => g.n ?? g.righe.length;

/** Gruppi della città: una voce per (fonte, tema, affidabilità), con il numero di informazioni. */
function gruppiInsieme() {
  if (!stato.insieme) return [];
  return stato.insieme.gruppi.map(([fonte, tema, affid, n]) => ({ fonte, tema, affid, n }));
}

function entitaDi(eid) {
  if (eid === 'self:tech' || eid === 'self:pop' || eid === 'nonnoto') return null;
  return stato.blocco?.entita?.[eid] ?? null;
}

/** Nome e righe (etichetta, valore) di una voce, per la scheda e per l'elenco. */
function voce(a) {
  const rec = stato.record;
  if (a.eid === 'self:tech') {
    return {
      tipo: 'edificio',
      titolo: rec.l ? indirizzoBreve(rec) : `Edificio ${stato.fid}`,
      righe: [
        ['Altezza', rec.a != null ? metri(rec.a) : null],
        ['Impronta', rec.m != null ? quadri(rec.m) : null],
        ['Uso dichiarato', rec.o ? `${stato.meta.usi[rec.o] ?? rec.o} (${rec.o})` : null],
        ['Coordinate', rec.p ? `${rec.p[1].toFixed(5)}, ${rec.p[0].toFixed(5)}` : null],
      ],
    };
  }
  if (a.eid === 'self:pop') {
    return {
      tipo: 'abitanti',
      titolo: 'Residenti stimati',
      righe: [
        ['Persone', numero(rec.ps)],
        ['Come', 'ripartizione dei residenti ISTAT della sezione sugli edifici (modello dasimetrico)'],
      ],
    };
  }
  if (a.eid === 'nonnoto') {
    return { tipo: 'nonnoto', titolo: 'Che cosa non sappiamo', righe: [] };
  }
  const e = entitaDi(a.eid);
  if (!e) return { tipo: 'altro', titolo: a.eid, righe: [] };
  const [tipo, nome, campi = {}] = e;
  const righe = [];
  const aggiungi = (etichetta, valore) => {
    if (valore == null || valore === '' || (Array.isArray(valore) && !valore.length)) return;
    righe.push([etichetta, Array.isArray(valore) ? valore.join(' · ') : valore]);
  };
  switch (tipo) {
    case 'monumento':
      aggiungi('Categoria', campi.categoria);
      break;
    case 'scuola':
      aggiungi('Tipo', campi.tipo);
      aggiungi('Indirizzo', campi.indirizzo);
      break;
    case 'seggio':
      aggiungi('Indirizzo', campi.indirizzo);
      aggiungi('Sezioni elettorali', campi.n_sezioni);
      break;
    case 'ufficio':
      aggiungi('Indirizzo', campi.indirizzo);
      aggiungi('Uffici nella sede', campi.n_uffici);
      aggiungi('Aree', campi.aree);
      break;
    case 'peba':
      aggiungi('Livello', campi.livello);
      aggiungi('Punteggio', campi.punteggio != null ? `${campi.punteggio}/100` : null);
      aggiungi('Criticità', campi.criticita);
      aggiungi('Indirizzo', campi.indirizzo);
      aggiungi('Foto del sopralluogo', campi.n_foto);
      break;
    case 'edificio3d':
      aggiungi('Piani', campi.piani);
      aggiungi('Stanze', campi.stanze);
      aggiungi('Nota', campi.nota);
      break;
    case 'mef':
      aggiungi('Natura', campi.natura);
      aggiungi('Uso', campi.utilizzo);
      aggiungi('Finalità', campi.finalita);
      aggiungi('Vincolo', campi.vincolo);
      aggiungi('Amministrazione', campi.amministrazione);
      aggiungi('Superficie', campi.superficie_mq != null ? quadri(campi.superficie_mq) : null);
      aggiungi('Epoca dichiarata', campi.epoca);
      aggiungi('Indirizzo', campi.indirizzo);
      break;
    case 'zto':
      aggiungi('Descrizione', campi.descrizione);
      break;
    case 'omi':
      aggiungi('Zona', campi.zona);
      break;
    case 'camminabilita':
      aggiungi('Classe', campi.classe != null ? `${campi.classe}/4` : null);
      break;
    case 'civico':
      aggiungi('Distanza dall\'edificio', campi.distanza_m != null ? metri(campi.distanza_m) : null);
      break;
    case 'sezione': {
      const id = a.eid.split(':')[1];
      const s = stato.sezioni.get(id);
      if (s) {
        aggiungi('Residenti 2021', numero(s.P1));
        aggiungi('Superficie', s.Area != null ? quadri(s.Area) : null);
        aggiungi('0–14 anni', numero(s.sotto15));
        aggiungi('65 anni e più', numero(s.sopra64));
      }
      break;
    }
    default:
      Object.entries(campi).forEach(([k, v]) => aggiungi(k, v));
  }
  return { tipo, titolo: nome, righe, foto: campi.foto, fotoNota: campi.foto_nota, url: campi.url };
}

/* ---------------------------------------------------------------- disegno */

function nodiEScala() {
  const gruppi = stato.gruppi;
  const fonti = new Map();
  const temi = new Map();
  for (const g of gruppi) {
    fonti.set(g.fonte, (fonti.get(g.fonte) ?? 0) + conta(g));
    temi.set(g.tema, (temi.get(g.tema) ?? 0) + conta(g));
  }
  const ordineFonti = [...fonti].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([f]) => f);
  const ordineTemi = stato.meta.ordine_temi.filter((t) => temi.has(t));
  const colonne = [ordineFonti.map((f) => `f:${f}`), ['e'], ordineTemi.map((t) => `t:${t}`)];
  const archi = [];
  for (const g of gruppi) {
    const n = conta(g);
    archi.push({ da: `f:${g.fonte}`, a: 'e', peso: n, gruppo: g });
    archi.push({ da: 'e', a: `t:${g.tema}`, peso: n, gruppo: g });
  }
  return { colonne, archi, fonti, temi };
}

function nodoConnesso(id) {
  if (!stato.scelto) return true;
  if (stato.scelto.tipo === 'edificio') return true;
  return id === stato.scelto.id || id === 'e';
}

function linkConnesso(arco) {
  if (!stato.scelto) return true;
  const { tipo, id } = stato.scelto;
  if (tipo === 'edificio') return true;
  if (tipo === 'fonte') return arco.gruppo.fonte === id.slice(2);
  if (tipo === 'tema') return arco.gruppo.tema === id.slice(2);
  return true;
}

function etichettaNodo(id) {
  if (id === 'e') {
    return stato.modo === 'insieme'
      ? `Palermo · ${numero(stato.insieme?.edifici)} edifici`
      : `Edificio ${stato.fid}`;
  }
  if (id.startsWith('f:')) {
    const f = id.slice(2);
    return `${ETICHETTA_FONTE[f] ?? stato.meta.fonti[f]?.nome ?? f} · ${stato.gruppi.filter((g) => g.fonte === f).reduce((s, g) => s + conta(g), 0)}`;
  }
  if (id.startsWith('t:')) {
    const t = id.slice(2);
    return `${stato.meta.temi[t] ?? t} · ${stato.gruppi.filter((g) => g.tema === t).reduce((s, g) => s + conta(g), 0)}`;
  }
  return id;
}

function coloreNodo(id) {
  if (id === 'e') return 'var(--text)';
  if (id.startsWith('f:')) return COLORE_FONTE[id.slice(2)] ?? '#9aa3ad';
  if (id.startsWith('t:')) return COLORE_TEMA[id.slice(2)] ?? '#9aa3ad';
  return '#9aa3ad';
}

function disegnaSankey() {
  const tela = $('#flussi-tela');
  tela.hidden = false;
  $('#flussi-messaggio').hidden = true;

  const { colonne, archi } = nodiEScala();
  const LARGO = 13;
  const { pos, attacco, peso, larghezza, altezza } = disponi(colonne, archi, {
    passo: 265, spazio: 17, largo: LARGO, margine: 150, altezzaMin: 300,
  });
  const LARGHEZZA = larghezza + 240;
  const ALTEZZA = altezza + 30;

  const radice = svg('svg', {
    width: LARGHEZZA, height: ALTEZZA, viewBox: `0 0 ${LARGHEZZA} ${ALTEZZA}`,
    role: 'img', 'aria-label': `${stato.modo === 'insieme' ? 'Flussi dei dati della città' : `Flussi dei dati dell'edificio ${stato.fid}`}: fonti a sinistra, ${stato.modo === 'insieme' ? 'città' : 'edificio'} al centro, temi a destra`,
  });

  for (const arco of archi) {
    const p = pos.get(arco.da);
    const q = pos.get(arco.a);
    if (!p || !q) continue;
    const a = attacco.get(arco);
    const x0 = p.x + LARGO, x1 = q.x;
    const spento = !linkConnesso(arco);
    const filo = svg('path', {
      d: nastro(x0, a.parte, x1, a.arriva), fill: 'none',
      stroke: COLORE_FONTE[arco.gruppo.fonte] ?? '#9aa3ad',
      'stroke-width': peso.get(arco),
      'stroke-dasharray': TRATTEGGIO[arco.gruppo.affid] ?? '',
      opacity: spento ? 0.07 : 0.38,
    });
    const titolo = svg('title');
    titolo.textContent = `${etichettaNodo(arco.da)} → ${etichettaNodo(arco.a)} · `
      + `${stato.meta.affidabilita[arco.gruppo.affid] ?? arco.gruppo.affid} · ${conta(arco.gruppo)} voci`;
    filo.append(titolo);
    radice.append(filo);
  }

  colonne.flat().forEach((id) => {
    const p = pos.get(id);
    if (!p) return;
    const acceso = nodoConnesso(id);
    const gruppo = svg('g', {
      class: 'nodo', tabindex: 0, role: 'button', 'aria-label': etichettaNodo(id),
      'aria-pressed': String(stato.scelto?.id === id),
      opacity: acceso ? 1 : 0.18,
    });
    gruppo.append(svg('rect', {
      class: 'flussi-rect', x: p.x, y: p.y, width: LARGO, height: p.h, rx: 3,
      fill: coloreNodo(id),
    }));
    const testo = etichettaNodo(id);
    const tutte = spezza(testo, id === 'e' ? 22 : 30);
    const righe = tutte.slice(0, 2);
    if (tutte.length > 2) righe[1] = `${righe[1]}…`;
    const testoEl = svg('text', { y: p.y + p.h / 2 - (righe.length - 1) * 6 });
    if (id === 'e') {
      testoEl.setAttribute('x', p.x + LARGO / 2);
      testoEl.setAttribute('text-anchor', 'middle');
      testoEl.setAttribute('y', p.y - (righe.length > 1 ? 20 : 8));
    } else if (id.startsWith('f:')) {
      testoEl.setAttribute('x', p.x - 9);
      testoEl.setAttribute('text-anchor', 'end');
    } else {
      testoEl.setAttribute('x', p.x + LARGO + 9);
      testoEl.setAttribute('text-anchor', 'start');
    }
    righe.forEach((r, i) => {
      const tspan = svg('tspan', { x: testoEl.getAttribute('x'), dy: i ? 13 : 0 });
      tspan.textContent = r;
      testoEl.append(tspan);
    });
    gruppo.append(testoEl);
    const premi = () => scegli(id);
    gruppo.addEventListener('click', premi);
    gruppo.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); premi(); }
    });
    radice.append(gruppo);
  });

  tela.replaceChildren(radice);
}

function nodi3D() {
  const { archi } = nodiEScala();
  const nodi = [];
  const aggiungi = (id, etichetta, categoria, colore, valore) => nodi.push({ id, etichetta, categoria, colore, valore });
  aggiungi('e', stato.modo === 'insieme' ? 'Palermo' : `Edificio ${stato.fid}`, 'centro', '#e8edf5', 1);
  const fonti = new Map();
  const temi = new Map();
  for (const a of archi) {
    if (a.da === 'e') temi.set(a.gruppo.tema, (temi.get(a.gruppo.tema) ?? 0) + conta(a.gruppo));
    else fonti.set(a.gruppo.fonte, (fonti.get(a.gruppo.fonte) ?? 0) + conta(a.gruppo));
  }
  for (const [f, v] of [...fonti].sort((a, b) => b[1] - a[1])) {
    aggiungi(`f:${f}`, ETICHETTA_CORTA[f] ?? f, 'fonti', COLORE_FONTE[f] ?? '#9aa3ad', v);
  }
  for (const t of stato.meta.ordine_temi.filter((x) => temi.has(x))) {
    aggiungi(`t:${t}`, TEMA_CORTO[t] ?? stato.meta.temi[t] ?? t, 'temi', COLORE_TEMA[t] ?? '#9aa3ad', temi.get(t));
  }
  const archi3d = archi.map((a) => ({
    da: a.da, a: a.a, n: conta(a.gruppo), peso: conta(a.gruppo), affid: a.gruppo.affid,
    colore: COLORE_FONTE[a.gruppo.fonte] ?? '#8a93a3',
  }));
  return { nodi, archi: archi3d };
}

function disegna3D() {
  const { nodi, archi } = nodi3D();
  const canvas = $('#flussi-canvas');
  if (!stato.grafo3d) {
    stato.grafo3d = creaGrafo3D(canvas, {
      nodi, archi,
      accese: stato.accese,
      selezione: stato.scelto?.id ?? null,
      movimento: stato.movimento,
      onScelta: (id) => scegli(id),
    });
  } else {
    stato.grafo3d.aggiorna({
      nodi, archi, accese: stato.accese,
      selezione: stato.scelto?.id ?? null,
      movimento: stato.movimento,
    });
  }
}

function mostraGrafici() {
  const elenco = stato.elenco;
  $('#flussi-grafo3d').hidden = elenco || stato.vista !== '3d';
  $('#flussi-tela').hidden = elenco || stato.vista !== 'sankey';
  $('#flussi-elenco').hidden = !elenco;
}

function scegli(id) {
  if (!id) {
    stato.scelto = null;
  } else {
    const tipo = id === 'e' ? 'edificio' : id.startsWith('f:') ? 'fonte' : 'tema';
    const gia = stato.scelto?.id === id;
    stato.scelto = gia ? null : {
      tipo, id,
      valore: id === 'e' ? (stato.modo === 'insieme' ? 'citta' : String(stato.fid)) : id.slice(2),
    };
  }
  disegna();
  scheda();
}

function disegna() {
  if (!stato.gruppi?.length) {
    $('#flussi-grafo3d').hidden = true;
    $('#flussi-tela').hidden = true;
    return;
  }
  $('#flussi-messaggio').hidden = true;
  mostraGrafici();
  if (stato.elenco) { disegnaElenco(); return; }
  if (stato.vista === '3d') disegna3D(); else disegnaSankey();
}

function mostraVista(vista) {
  stato.vista = vista;
  stato.elenco = false;
  $('#flussi-vista-elenco').setAttribute('aria-pressed', 'false');
  $('#flussi-vista-3d').setAttribute('aria-pressed', String(vista === '3d'));
  $('#flussi-vista-sankey').setAttribute('aria-pressed', String(vista === 'sankey'));
  mostraGrafici();
  if (stato.elenco) return;
  if (stato.vista === '3d') disegna3D(); else disegnaSankey();
}

function spezza(testo, massimo) {
  const parole = String(testo).split(' ');
  const righe = [''];
  parole.forEach((w) => {
    const u = righe.at(-1);
    if (u && `${u} ${w}`.length > massimo) righe.push(w);
    else righe[righe.length - 1] = u ? `${u} ${w}` : w;
  });
  return righe;
}

/* ---------------------------------------------------------------- scheda */

function badge(affid) {
  const b = crea('span', `flussi-badge ${affid}`, stato.meta.affidabilita[affid] ?? affid);
  return b;
}

function galleria(foto, alt, classe = 'flussi-foto', massimo = 3) {
  if (!foto) return null;
  const immagini = [].concat(foto).filter(Boolean).slice(0, massimo);
  if (!immagini.length) return null;
  const figura = crea('figure', classe);
  immagini.forEach((src, i) => {
    const a = crea('a');
    a.href = src;
    a.target = '_blank';
    a.rel = 'noopener';
    const img = crea('img');
    img.src = src;
    img.loading = 'lazy';
    img.alt = immagini.length > 1 ? `${alt} — immagine ${i + 1}` : alt;
    a.append(img);
    figura.append(a);
  });
  return figura;
}

function rigaVoce(a) {
  const v = voce(a);
  const riga = crea('div', 'flussi-riga');
  const testa = crea('div', 'flussi-riga-testa');
  testa.append(crea('strong', null, v.titolo));
  testa.append(badge(a.affid));
  const fonte = crea('span', 'flussi-fonte', stato.meta.fonti[a.fonte]?.nome ?? a.fonte);
  testa.append(fonte);
  riga.append(testa);
  if (v.righe.length) {
    const dl = crea('dl');
    v.righe.forEach(([k, valore]) => {
      if (valore == null || valore === '') return;
      dl.append(crea('dt', null, k), crea('dd', null, String(valore)));
    });
    if (dl.children.length) riga.append(dl);
  }
  const foto = galleria(v.foto, v.titolo);
  if (foto) {
    riga.append(foto);
    if (v.fotoNota) riga.append(crea('p', 'flussi-motivo', `Foto: ${v.fotoNota}`));
  }
  if (v.url) {
    const link = crea('a', 'flussi-link-fonte', 'Scheda sul Portale del Turismo');
    link.href = v.url;
    link.target = '_blank';
    link.rel = 'noopener';
    riga.append(link);
  }
  if (a.motivo) riga.append(crea('p', 'flussi-motivo', a.motivo));
  if (a.condivisa > 0) {
    riga.append(crea('p', 'flussi-condivisa', `Lo stesso dato è attribuito ad altri ${a.condivisa} edifici: non è un bene esclusivo di questo.`));
  }
  return riga;
}

function sezioneTema(tema, righe) {
  const h = crea('h3', null, stato.meta.temi[tema] ?? tema);
  if (tema === 'nonnoto') {
    const ul = crea('ul');
    stato.meta.non_noto.forEach(([, titolo, testo]) => {
      const li = crea('li');
      li.append(crea('strong', null, titolo), document.createTextNode(` — ${testo}`));
      ul.append(li);
    });
    return [h, ul];
  }
  if (righe.length > 4) {
    const det = crea('details');
    const som = crea('summary', null, `${stato.meta.temi[tema] ?? tema} (${righe.length})`);
    som.className = 'flussi-sommario';
    det.append(som);
    righe.forEach((a) => det.append(rigaVoce(a)));
    return [det];
  }
  return [h, ...righe.map(rigaVoce)];
}

function apriSchedaCompleta() {
  const rec = stato.record;
  if (!rec?.p) return;
  const [lon, lat] = rec.p;
  const iframe = $('#flussi-scheda-iframe');
  iframe.src = `mappa.html?scheda=${lat.toFixed(5)},${lon.toFixed(5)}&solo-scheda=1#18/${lat.toFixed(5)}/${lon.toFixed(5)}`;
  const dialogo = $('#flussi-scheda-dialog');
  if (!dialogo.open) dialogo.showModal();
}

function chiudiSchedaCompleta() {
  const dialogo = $('#flussi-scheda-dialog');
  if (dialogo.open) dialogo.close();
}

function scheda() {
  const schedaEl = $('#fascicolo');
  schedaEl.replaceChildren();
  if (stato.modo === 'insieme') {
    if (stato.scelto?.tipo === 'fonte') return schedaInsiemeFonte(stato.scelto.id.slice(2), schedaEl);
    if (stato.scelto?.tipo === 'tema') return schedaInsiemeTema(stato.scelto.id.slice(2), schedaEl);
    return schedaInsiemeCentro(schedaEl);
  }
  if (!stato.record) return;

  if (stato.scelto) {
    const { tipo, id } = stato.scelto;
    if (tipo === 'fonte') return schedaFonte(id.slice(2), schedaEl);
    if (tipo === 'tema') return schedaTema(id.slice(2), schedaEl);
    if (tipo === 'edificio') return schedaEdificio(schedaEl);
  }
  return schedaEdificio(schedaEl);
}

function tornaInsieme() {
  stato.modo = 'insieme';
  stato.fid = null;
  stato.record = null;
  stato.attr = null;
  stato.scelto = null;
  stato.gruppi = gruppiInsieme();
  const url = new URL(location.href);
  url.searchParams.delete('fid');
  history.replaceState(null, '', url);
  if (!stato.insieme) {
    $('#flussi-tela').hidden = true;
    $('#flussi-messaggio').hidden = false;
    return;
  }
  $('#flussi-messaggio').hidden = true;
  $('#flussi-tela').hidden = false;
  $('#flussi-elenco').hidden = true;
  const titolo = document.querySelector('.flussi-introduzione h1');
  if (titolo) titolo.textContent = 'Che cosa sappiamo degli edifici di Palermo';
  document.title = 'Che cosa sappiamo degli edifici di Palermo · Palermo Digital Twin';
  legenda();
  disegna();
  scheda();
}

function schedaInsiemeCentro(schedaEl) {
  const ins = stato.insieme ?? {};
  const fonti = Object.keys(ins.fonti ?? {}).length;
  schedaEl.append(crea('h2', null, 'Palermo, edificio per edificio'));
  schedaEl.append(crea('p', 'flussi-sottotitolo',
    `${numero(ins.edifici)} edifici, ${numero(fonti)} fonti, ${numero(stato.gruppi?.length)} collegamenti fra fonte e tema.`));
  const az = crea('div', 'flussi-azioni');
  const mappa = crea('a', null, 'Apri la mappa');
  mappa.href = 'mappa.html';
  az.append(mappa);
  schedaEl.append(az);
  schedaEl.append(crea('p', 'flussi-motivo', 'Dalla mappa clicca un edificio e poi «Che cosa sappiamo di questo edificio». Oppure scegli un esempio qui sotto, o cerca un indirizzo nella barra in alto.'));

  if (ins.esempi?.length) {
    schedaEl.append(crea('h3', null, 'Da dove cominciare'));
    const ul = crea('ul', 'flussi-esempi-lista');
    ins.esempi.forEach((e) => {
      const li = crea('li');
      if (e.foto) {
        const img = crea('img');
        img.src = e.foto;
        img.loading = 'lazy';
        img.alt = e.nome;
        li.append(img);
      }
      const b = crea('button', null, e.nome);
      b.type = 'button';
      b.addEventListener('click', () => apri(e.fid));
      const fid = crea('small', null, `fid ${e.fid}`);
      li.append(b, fid);
      ul.append(li);
    });
    schedaEl.append(ul);
  }

  schedaEl.append(crea('h3', null, 'Come si legge'));
  const ul = crea('ul');
  [
    'I nastri a sinistra sono le fonti, al centro la città, a destra i temi: lo spessore è in scala compressa, non un valore misurato.',
    'Il colore del nastro è la fonte; il tratteggio è l\'affidabilità: certo, probabile, stima, dato della zona.',
    'Clicca una fonte o un tema per vedere quante informazioni porta e su quanti edifici.',
  ].forEach((t) => ul.append(crea('li', null, t)));
  schedaEl.append(ul);
}

function schedaInsiemeFonte(fonte, schedaEl) {
  const info = stato.meta.fonti[fonte] ?? { nome: fonte };
  const ins = stato.insieme ?? {};
  schedaEl.append(crea('h2', null, `Fonte: ${info.nome ?? fonte}`));
  schedaEl.append(crea('p', 'flussi-sottotitolo', [
    info.data ? `Dati ${info.data}` : '', info.licenza,
    `${numero(ins.fonti?.[fonte])} informazioni`, `${numero(ins.edifici_per_fonte?.[fonte])} edifici`,
  ].filter(Boolean).join(' · ')));
  if (info.url) {
    const az = crea('div', 'flussi-azioni');
    const a = crea('a', null, 'Sito della fonte');
    a.href = info.url; a.target = '_blank'; a.rel = 'noopener';
    az.append(a);
    schedaEl.append(az);
  }
  schedaEl.append(crea('h3', null, 'Che cosa dice'));
  const ul = crea('ul');
  stato.gruppi.filter((g) => g.fonte === fonte).sort((a, b) => conta(b) - conta(a)).forEach((g) => {
    const li = crea('li');
    li.append(crea('strong', null, stato.meta.temi[g.tema] ?? g.tema));
    li.append(document.createTextNode(` — ${numero(conta(g))} · ${stato.meta.affidabilita[g.affid] ?? g.affid}`));
    ul.append(li);
  });
  schedaEl.append(ul);
  schedaEl.append(crea('p', 'flussi-motivo', 'Per il dettaglio di un edificio apri la mappa o scegli un esempio nella schermata d\'insieme.'));
  const esci = crea('button', 'flussi-pulsante', 'Esci dalla selezione');
  esci.type = 'button';
  esci.addEventListener('click', () => { stato.scelto = null; disegna(); scheda(); });
  schedaEl.append(esci);
}

function schedaInsiemeTema(tema, schedaEl) {
  const ins = stato.insieme ?? {};
  schedaEl.append(crea('h2', null, stato.meta.temi[tema] ?? tema));
  schedaEl.append(crea('p', 'flussi-sottotitolo', [
    `${numero(ins.temi?.[tema])} informazioni`, `${numero(ins.edifici_per_tema?.[tema])} edifici`,
  ].filter(Boolean).join(' · ')));
  if (tema === 'nonnoto') {
    const ul = crea('ul');
    stato.meta.non_noto.forEach(([, titolo, testo]) => {
      const li = crea('li');
      li.append(crea('strong', null, titolo), document.createTextNode(` — ${testo}`));
      ul.append(li);
    });
    schedaEl.append(ul);
  } else {
    schedaEl.append(crea('h3', null, 'Da quali fonti'));
    const ul = crea('ul');
    stato.gruppi.filter((g) => g.tema === tema).sort((a, b) => conta(b) - conta(a)).forEach((g) => {
      const li = crea('li');
      li.append(crea('strong', null, ETICHETTA_FONTE[g.fonte] ?? g.fonte));
      li.append(document.createTextNode(` — ${numero(conta(g))} · ${stato.meta.affidabilita[g.affid] ?? g.affid}`));
      ul.append(li);
    });
    schedaEl.append(ul);
  }
  schedaEl.append(crea('p', 'flussi-motivo', 'Per il dettaglio di un edificio apri la mappa o scegli un esempio nella schermata d\'insieme.'));
  const esci = crea('button', 'flussi-pulsante', 'Esci dalla selezione');
  esci.type = 'button';
  esci.addEventListener('click', () => { stato.scelto = null; disegna(); scheda(); });
  schedaEl.append(esci);
}

function indirizzoBreve(rec) {
  if (!rec.l) return '';
  const visti = new Set();
  const parti = rec.l.split(';').map((s) => s.trim()).filter(Boolean)
    .filter((s) => { if (visti.has(s)) return false; visti.add(s); return true; });
  return parti.slice(0, 2).join('; ');
}

function intestazioneEdificio(schedaEl, titolo, sottotitolo) {
  const rec = stato.record;
  schedaEl.append(crea('h2', null, titolo || indirizzoBreve(rec) || `Edificio ${stato.fid}`));
  if (sottotitolo) schedaEl.append(crea('p', 'flussi-sottotitolo', sottotitolo));
  const chips = crea('div', 'flussi-chips');
  chips.append(crea('span', 'flussi-chip', `fid ${stato.fid}`));
  if (rec.o) chips.append(crea('span', 'flussi-chip', stato.meta.usi[rec.o] ?? rec.o));
  if (rec.ps != null) chips.append(crea('span', 'flussi-chip', `${numero(rec.ps)} residenti stimati`));
  schedaEl.append(chips);
}

function azioni(schedaEl) {
  const rec = stato.record;
  const azioniEl = crea('div', 'flussi-azioni');
  if (rec.p) {
    const a = crea('a', null, 'Apri sulla mappa');
    a.href = `mappa.html?scheda=${rec.p[1].toFixed(5)},${rec.p[0].toFixed(5)}`;
    azioniEl.append(a);
  }
  const completa = crea('button', null, 'Scheda completa');
  completa.type = 'button';
  completa.title = 'Apre la scheda della mappa con tutti i tab: Walkably, urbanistica, mercato, popolazione, PNRR, opere, piano triennale, pronto soccorso, RNDT';
  completa.addEventListener('click', apriSchedaCompleta);
  azioniEl.append(completa);
  const scarica = crea('button', null, 'Scarica JSON');
  scarica.type = 'button';
  scarica.addEventListener('click', () => {
    const dati = {
      edificio: stato.fid,
      record: stato.record,
      attribuzioni: stato.attr.map((a) => ({
        tema: a.tema, entita: a.eid, affidabilita: a.affid, motivo: a.motivo, fonte: a.fonte,
      })),
    };
    const blob = new Blob([JSON.stringify(dati, null, 2)], { type: 'application/json' });
    const link = crea('a');
    link.href = URL.createObjectURL(blob);
    link.download = `edificio-${stato.fid}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  });
  azioniEl.append(scarica);
  const torna = crea('button', null, '← Torna all\'insieme');
  torna.type = 'button';
  torna.addEventListener('click', tornaInsieme);
  azioniEl.append(torna);
  schedaEl.append(azioniEl);
}

function schedaEdificio(schedaEl) {
  const rec = stato.record;
  const perTema = new Map();
  for (const a of stato.attr) {
    if (!perTema.has(a.tema)) perTema.set(a.tema, []);
    perTema.get(a.tema).push(a);
  }

  // In breve: il nome viene solo da un'identità certa o probabile, mai inventato.
  const rango = { monumento: 0, scuola: 1, seggio: 2, civico: 3 };
  const identita = (perTema.get('identita') ?? [])
    .filter((a) => a.eid !== 'self:tech')
    .sort((a, b) => {
      const ea = entitaDi(a.eid); const eb = entitaDi(b.eid);
      return (rango[ea?.[0]] ?? 9) - (rango[eb?.[0]] ?? 9)
        || (a.affid === 'certa' ? 0 : 1) - (b.affid === 'certa' ? 0 : 1);
    });
  const nomi = identita.map((a) => ({ a, v: voce(a) })).filter((x) => !['civico'].includes(x.v.tipo));
  const nome = nomi[0]?.v.titolo ?? '';
  const indirizzo = indirizzoBreve(rec);
  const contesto = [rec.c ? `Circoscrizione ${rec.c}` : '', rec.q, rec.u].filter(Boolean).join(' · ');
  const sottotitolo = [nome ? indirizzo : '', contesto].filter(Boolean).join(' · ');
  intestazioneEdificio(schedaEl, nome || indirizzo, sottotitolo);
  azioni(schedaEl);

  const conFoto = stato.attr.map((a) => ({ a, v: voce(a) })).find((x) => x.v.foto);
  if (conFoto) {
    const hero = galleria(conFoto.v.foto, conFoto.v.titolo, 'flussi-hero', 1);
    if (hero) {
      schedaEl.append(hero);
      if (conFoto.v.fotoNota) schedaEl.append(crea('p', 'flussi-motivo', `Foto: ${conFoto.v.fotoNota}`));
    }
  }

  if (nomi.length) {
    schedaEl.append(crea('h3', null, 'In breve'));
    const ul = crea('ul');
    nomi.slice(0, 6).forEach(({ a, v }) => {
      const li = crea('li');
      li.append(crea('strong', null, v.titolo));
      li.append(document.createTextNode(' · '));
      li.append(badge(a.affid));
      ul.append(li);
    });
    schedaEl.append(ul);
  }

  // Il record tecnico e i temi, nell'ordine del fascicolo.
  const ordine = stato.meta.ordine_temi.filter((t) => perTema.has(t) && !['nonnoto'].includes(t));
  const tecnico = perTema.get('edificio') ?? [];
  if (tecnico.length) {
    schedaEl.append(crea('h3', null, 'Forma e uso'));
    tecnico.forEach((a) => schedaEl.append(rigaVoce(a)));
  }
  for (const tema of ordine) {
    if (tema === 'edificio') continue;
    const righe = perTema.get(tema);
    if (tema === 'identita') {
      // le identità sono già «In breve»: restano le righe complete sotto
      schedaEl.append(crea('h3', null, 'Identità e nome'));
      identita.forEach((a) => schedaEl.append(rigaVoce(a)));
      continue;
    }
    sezioneTema(tema, righe).forEach((el) => schedaEl.append(el));
  }

  const fontiUsate = [...new Set(stato.attr.map((a) => a.fonte))];
  const fontiEl = crea('div', 'flussi-fonti');
  fontiEl.append(crea('h3', null, 'Fonti consultate'));
  const ul = crea('ul');
  fontiUsate.forEach((f) => {
    const info = stato.meta.fonti[f];
    const li = crea('li');
    if (info?.url) {
      const a = crea('a', null, info.nome ?? f);
      a.href = info.url; a.target = '_blank'; a.rel = 'noopener';
      li.append(a);
    } else {
      li.append(crea('span', null, info?.nome ?? f));
    }
    li.append(document.createTextNode(`${info?.data ? ` · ${info.data}` : ''}${info?.licenza ? ` · ${info.licenza}` : ''}`));
    ul.append(li);
  });
  fontiEl.append(ul);
  fontiEl.append(crea('p', 'flussi-motivo', stato.meta.nota));
  schedaEl.append(fontiEl);

  schedaEl.append(crea('h3', null, 'Che cosa non sappiamo'));
  const nonNoto = crea('ul');
  stato.meta.non_noto.forEach(([, titolo, testo]) => {
    const li = crea('li');
    li.append(crea('strong', null, titolo), document.createTextNode(` — ${testo}`));
    nonNoto.append(li);
  });
  schedaEl.append(nonNoto);
}

function schedaFonte(fonte, schedaEl) {
  const info = stato.meta.fonti[fonte] ?? { nome: fonte };
  schedaEl.append(crea('h2', null, `Fonte: ${info.nome ?? fonte}`));
  schedaEl.append(crea('p', 'flussi-sottotitolo',
    [info.data ? `Dati ${info.data}` : '', info.licenza, `${stato.attr.filter((a) => a.fonte === fonte).length} voci`].filter(Boolean).join(' · ')));
  if (info.url) {
    const azioniEl = crea('div', 'flussi-azioni');
    const a = crea('a', null, 'Sito della fonte');
    a.href = info.url; a.target = '_blank'; a.rel = 'noopener';
    azioniEl.append(a);
    schedaEl.append(azioniEl);
  }
  const perTema = new Map();
  for (const a of stato.attr.filter((x) => x.fonte === fonte)) {
    if (!perTema.has(a.tema)) perTema.set(a.tema, []);
    perTema.get(a.tema).push(a);
  }
  for (const tema of stato.meta.ordine_temi) {
    const righe = perTema.get(tema);
    if (!righe) continue;
    schedaEl.append(crea('h3', null, stato.meta.temi[tema] ?? tema));
    righe.forEach((a) => schedaEl.append(rigaVoce(a)));
  }
  schedaEl.append(crea('p', 'flussi-motivo', 'Per tornare al fascicolo dell\'edificio, scegli di nuovo il nodo centrale o premi «Esci dalla selezione».'));
  const esci = crea('button', 'flussi-pulsante', 'Esci dalla selezione');
  esci.type = 'button';
  esci.addEventListener('click', () => { stato.scelto = null; disegna(); scheda(); });
  schedaEl.append(esci);
}

function schedaTema(tema, schedaEl) {
  schedaEl.append(crea('h2', null, stato.meta.temi[tema] ?? tema));
  const righe = stato.attr.filter((a) => a.tema === tema);
  schedaEl.append(crea('p', 'flussi-sottotitolo', `${righe.length} voci`));
  if (tema === 'nonnoto') {
    const ul = crea('ul');
    stato.meta.non_noto.forEach(([, titolo, testo]) => {
      const li = crea('li');
      li.append(crea('strong', null, titolo), document.createTextNode(` — ${testo}`));
      ul.append(li);
    });
    schedaEl.append(ul);
  } else {
    righe.forEach((a) => schedaEl.append(rigaVoce(a)));
  }
  const esci = crea('button', 'flussi-pulsante', 'Esci dalla selezione');
  esci.type = 'button';
  esci.addEventListener('click', () => { stato.scelto = null; disegna(); scheda(); });
  schedaEl.append(esci);
}

/* ---------------------------------------------------------------- elenco */

function disegnaElenco() {
  const contenitore = $('#flussi-elenco');
  contenitore.replaceChildren();
  if (stato.modo === 'insieme') return disegnaElencoInsieme(contenitore);
  if (!stato.record) return;
  const table = crea('table');
  const thead = crea('thead');
  const tr = crea('tr');
  ['Tema', 'Voce', 'Dettagli', 'Affidabilità', 'Fonte', 'Motivo'].forEach((t) => tr.append(crea('th', null, t)));
  thead.append(tr);
  table.append(thead);
  const corpo = crea('tbody');
  const ordine = new Map(stato.meta.ordine_temi.map((t, i) => [t, i]));
  const righe = [...stato.attr].sort((a, b) => (ordine.get(a.tema) - ordine.get(b.tema)) || voce(a).titolo.localeCompare(voce(b).titolo));
  for (const a of righe) {
    const v = voce(a);
    const tr2 = crea('tr');
    tr2.append(crea('td', null, stato.meta.temi[a.tema] ?? a.tema));
    tr2.append(crea('td', null, v.titolo));
    tr2.append(crea('td', null, v.righe.map(([k, x]) => `${k}: ${x}`).join(' · ')));
    const td = crea('td'); td.append(badge(a.affid)); tr2.append(td);
    tr2.append(crea('td', null, stato.meta.fonti[a.fonte]?.nome ?? a.fonte));
    tr2.append(crea('td', null, a.motivo));
    corpo.append(tr2);
  }
  table.append(corpo);
  contenitore.append(table);
}

function disegnaElencoInsieme(contenitore) {
  const table = crea('table');
  const thead = crea('thead');
  const tr = crea('tr');
  ['Fonte', 'Tema', 'Affidabilità', 'Voci'].forEach((t) => tr.append(crea('th', null, t)));
  thead.append(tr);
  table.append(thead);
  const corpo = crea('tbody');
  [...stato.gruppi].sort((a, b) => conta(b) - conta(a)).forEach((g) => {
    const tr2 = crea('tr');
    tr2.append(crea('td', null, ETICHETTA_FONTE[g.fonte] ?? g.fonte));
    tr2.append(crea('td', null, stato.meta.temi[g.tema] ?? g.tema));
    const td = crea('td'); td.append(badge(g.affid)); tr2.append(td);
    tr2.append(crea('td', null, numero(conta(g))));
    corpo.append(tr2);
  });
  table.append(corpo);
  contenitore.append(table);
  contenitore.append(crea('p', 'flussi-nota', 'Conteggi sull\'intera città. Le etichette dei temi e delle fonti si aprono nella scheda a destra.'));
}

/* ---------------------------------------------------------------- legenda */

function legenda() {
  const el = $('#flussi-legenda');
  el.replaceChildren();
  if (!stato.gruppi?.length) { el.hidden = true; return; }
  el.hidden = false;

  const fontiPresenti = [...new Set(stato.gruppi.map((g) => g.fonte))];
  const bloccoFonti = crea('div');
  bloccoFonti.append(crea('h2', null, 'Colore = fonte'));
  const ul = crea('ul');
  fontiPresenti.forEach((f) => {
    const li = crea('li');
    const pallino = crea('span', 'flussi-pallino');
    pallino.style.background = COLORE_FONTE[f] ?? '#9aa3ad';
    li.append(pallino, crea('span', null, ETICHETTA_FONTE[f] ?? stato.meta.fonti[f]?.nome ?? f));
    ul.append(li);
  });
  bloccoFonti.append(ul);

  const bloccoAffid = crea('div');
  bloccoAffid.append(crea('h2', null, 'Tratteggio = affidabilità'));
  const ul2 = crea('ul');
  const stile = { certa: 'solid', probabile: 'dashed', stima: 'dotted', zona: 'double', assente: 'dashed' };
  Object.keys(TRATTEGGIO).forEach((a) => {
    const li = crea('li');
    const campione = crea('span', 'flussi-campione');
    campione.style.borderTopColor = 'var(--text)';
    campione.style.borderTopStyle = stile[a] ?? 'solid';
    campione.style.borderTopWidth = a === 'zona' ? '3px' : '4px';
    campione.style.opacity = a === 'assente' ? '0.55' : '1';
    li.append(campione, crea('span', null, stato.meta.affidabilita[a] ?? a));
    ul2.append(li);
  });
  bloccoAffid.append(ul2);

  const bloccoCategorie = crea('div');
  bloccoCategorie.append(crea('h2', null, 'Categorie (grafo 3D)'));
  const ul3 = crea('ul');
  [['fonti', 'Fonti'], ['temi', 'Temi'], ['centro', stato.modo === 'insieme' ? 'Città' : 'Edificio']].forEach(([id, etichetta]) => {
    const li = crea('li');
    const b = crea('button', 'flussi-categoria', etichetta);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(stato.accese.has(id)));
    b.addEventListener('click', () => {
      if (stato.accese.has(id)) stato.accese.delete(id); else stato.accese.add(id);
      b.setAttribute('aria-pressed', String(stato.accese.has(id)));
      if (stato.vista === '3d' && !stato.elenco) stato.grafo3d?.aggiorna({ accese: stato.accese });
      else disegna();
    });
    li.append(b);
    ul3.append(li);
  });
  bloccoCategorie.append(ul3);

  el.append(bloccoFonti, bloccoAffid, bloccoCategorie);
}

/* ---------------------------------------------------------------- azioni */

async function apri(fid) {
  const n = Number(fid);
  if (!Number.isInteger(n) || n < 1) return;
  stato.fid = n;
  stato.scelto = null;
  stato.record = null;
  stato.attr = null;
  stato.gruppi = null;
  $('#flussi-messaggio').hidden = false;
  $('#flussi-messaggio').replaceChildren(crea('p', 'flussi-attesa', 'Carico il fascicolo…'));
  $('#flussi-tela').hidden = true;
  $('#flussi-elenco').hidden = true;
  $('#fascicolo').replaceChildren();

  try {
    const b = n % stato.meta.blocchi;
    const blocco = await caricaBlocco(b);
    const rec = blocco.edifici[String(n)];
    if (!rec) throw new Error(`L'edificio ${n} non è in questo blocco. Controlla il numero.`);
    stato.record = rec;
    stato.attr = modello();
    stato.gruppi = raggruppa(stato.attr);
    stato.modo = 'edificio';
    const titolo = document.querySelector('.flussi-introduzione h1');
    if (titolo) titolo.textContent = 'Che cosa sappiamo di un edificio';
    document.title = `${rec.l || `Edificio ${n}`} · Palermo Digital Twin`;
    const url = new URL(location.href);
    url.searchParams.set('fid', String(n));
    history.replaceState(null, '', url);
    $('#flussi-messaggio').hidden = true;
    $('#flussi-tela').hidden = false;
    legenda();
    disegna();
    scheda();
  } catch (errore) {
    $('#flussi-messaggio').hidden = false;
    const torna = crea('button', 'flussi-pulsante', '← Torna all\'insieme');
    torna.type = 'button';
    torna.addEventListener('click', tornaInsieme);
    $('#flussi-messaggio').replaceChildren(
      crea('h2', null, 'Non riesco ad aprire l\'edificio'),
      crea('p', 'flussi-errore', errore.message ?? String(errore)),
      crea('p', null, 'Riprova con un numero diverso o scegli un esempio.'),
      torna,
    );
    $('#flussi-legenda').hidden = true;
    $('#flussi-tela').hidden = true;
    $('#flussi-elenco').hidden = true;
  }
}

function mostraElenco(si) {
  stato.elenco = si;
  $('#flussi-vista-elenco').setAttribute('aria-pressed', String(si));
  mostraGrafici();
  if (si) disegnaElenco(); else disegna();
}

async function cercaVia() {
  const q = normalizza($('#flussi-via').value);
  const risultati = $('#flussi-risultati');
  risultati.hidden = false;
  risultati.replaceChildren();
  if (!q) { risultati.hidden = true; return; }
  risultati.append(crea('span', 'flussi-vuoto', 'Cerco…'));
  try {
    const indice = await caricaIndice();
    const trovati = indice.filter(([, via]) => normalizza(via).includes(q)).slice(0, 12);
    risultati.replaceChildren();
    if (!trovati.length) {
      risultati.append(crea('span', 'flussi-vuoto', 'Nessun indirizzo trovato. La ricerca copre solo gli edifici con un civico.'));
      return;
    }
    trovati.forEach(([fid, via, circ, quart]) => {
      const b = crea('button', null, `${via}${quart ? ` · ${quart}` : circ ? ` · ${circ}` : ''}`);
      b.type = 'button';
      b.addEventListener('click', () => { risultati.hidden = true; apri(fid); });
      risultati.append(b);
    });
  } catch (errore) {
    risultati.replaceChildren(crea('span', 'flussi-vuoto', `Ricerca non disponibile: ${errore.message}`));
  }
}

function esempi() {
  const scelta = $('#flussi-esempi');
  [
    [52553, 'Cappella Palatina'],
    [53336, 'Cattedrale'],
    [56631, 'Uffici Via Roma 209'],
    [57536, 'PEBA Piazza Marina 46'],
    [1, 'Un edificio qualunque'],
  ].forEach(([fid, nome]) => {
    const o = crea('option', null, `${nome} (${fid})`);
    o.value = String(fid);
    scelta.append(o);
  });
  scelta.addEventListener('change', () => {
    if (!scelta.value) return;
    apri(scelta.value);
    scelta.value = '';
  });
}

function collega() {
  $('#flussi-cerca').addEventListener('submit', (e) => {
    e.preventDefault();
    apri($('#flussi-fid').value);
  });
  $('#flussi-cerca-via').addEventListener('click', cercaVia);
  $('#flussi-via').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); cercaVia(); }
  });
  $('#flussi-scheda-chiudi').addEventListener('click', chiudiSchedaCompleta);
  $('#flussi-scheda-dialog').addEventListener('close', () => { $('#flussi-scheda-iframe').src = 'about:blank'; });
  $('#flussi-scheda-dialog').addEventListener('click', (e) => {
    if (e.target === $('#flussi-scheda-dialog')) chiudiSchedaCompleta();
  });
  $('#flussi-vista-elenco').addEventListener('click', () => mostraElenco(!stato.elenco));
  $('#flussi-vista-3d').addEventListener('click', () => mostraVista('3d'));
  $('#flussi-vista-sankey').addEventListener('click', () => mostraVista('sankey'));
  $('#flussi-movimento').setAttribute('aria-pressed', String(stato.movimento));
  $('#flussi-movimento').addEventListener('click', () => {
    stato.movimento = !stato.movimento;
    $('#flussi-movimento').setAttribute('aria-pressed', String(stato.movimento));
    stato.grafo3d?.aggiorna({ movimento: stato.movimento });
  });
  document.querySelectorAll('.flussi-esempi button').forEach((b) => {
    b.addEventListener('click', () => apri(b.dataset.fid));
  });
}

export async function avviaFlussi() {
  collega();
  esempi();
  // indicatori di sezione in secondo piano: non servono per disegnare il grafo
  caricaSezioni();
  try {
    await caricaMeta();
  } catch (errore) {
    $('#flussi-messaggio').replaceChildren(
      crea('h2', null, 'Dati non disponibili'),
      crea('p', 'flussi-errore', `Non riesco a leggere l'indice dei flussi: ${errore.message}`),
    );
    return;
  }
  try {
    await caricaInsieme();
  } catch { /* senza insieme.json la pagina apre comunque un edificio dal numero o dall'indirizzo */ }
  const fid = new URL(location.href).searchParams.get('fid');
  if (fid) apri(fid);
  else tornaInsieme();
}

// Aggancio per i test e per chi vuole aprire un edificio da un'altra pagina (es. la mappa).
window.dtFlussi = { apri, tornaInsieme, scelte: () => stato.grafo3d?.scelte() ?? [], debug: () => stato.grafo3d?.debug() ?? null };
