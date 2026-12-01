// Fascicolo-flusso di un edificio: fonti → edificio → temi, con il livello di affidabilità.
// I dati stanno in dati/grafo/flussi/ (un blocco per fid % blocchi, più meta.json).
import { disponi, nastro } from './sankey.js';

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

const stato = {
  meta: null,
  sezioni: new Map(),
  indice: null,
  bloccoNum: null,
  blocco: null,
  fid: null,
  record: null,
  attr: null,
  gruppi: null,
  scelto: null,
  vista: 'grafo',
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
  return { tipo, titolo: nome, righe };
}

/* ---------------------------------------------------------------- disegno */

function nodiEScala() {
  const gruppi = stato.gruppi;
  const fonti = new Map();
  const temi = new Map();
  for (const g of gruppi) {
    fonti.set(g.fonte, (fonti.get(g.fonte) ?? 0) + g.righe.length);
    temi.set(g.tema, (temi.get(g.tema) ?? 0) + g.righe.length);
  }
  const ordineFonti = [...fonti].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([f]) => f);
  const ordineTemi = stato.meta.ordine_temi.filter((t) => temi.has(t));
  const colonne = [ordineFonti.map((f) => `f:${f}`), ['e'], ordineTemi.map((t) => `t:${t}`)];
  const archi = [];
  for (const g of gruppi) {
    const n = g.righe.length;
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
  if (id === 'e') return `Edificio ${stato.fid}`;
  if (id.startsWith('f:')) {
    const f = id.slice(2);
    return `${ETICHETTA_FONTE[f] ?? stato.meta.fonti[f]?.nome ?? f} · ${stato.gruppi.filter((g) => g.fonte === f).reduce((s, g) => s + g.righe.length, 0)}`;
  }
  if (id.startsWith('t:')) {
    const t = id.slice(2);
    return `${stato.meta.temi[t] ?? t} · ${stato.gruppi.filter((g) => g.tema === t).reduce((s, g) => s + g.righe.length, 0)}`;
  }
  return id;
}

function coloreNodo(id) {
  if (id === 'e') return 'var(--text)';
  if (id.startsWith('f:')) return COLORE_FONTE[id.slice(2)] ?? '#9aa3ad';
  if (id.startsWith('t:')) return COLORE_TEMA[id.slice(2)] ?? '#9aa3ad';
  return '#9aa3ad';
}

function disegna() {
  const tela = $('#flussi-tela');
  if (!stato.record) { tela.hidden = true; return; }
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
    role: 'img', 'aria-label': `Flussi dei dati dell'edificio ${stato.fid}: fonti a sinistra, edificio al centro, temi a destra`,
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
      + `${stato.meta.affidabilita[arco.gruppo.affid] ?? arco.gruppo.affid} · ${arco.gruppo.righe.length} voci`;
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
    const tutte = spezza(testo, id === 'e' ? 16 : 30);
    const righe = tutte.slice(0, 2);
    if (tutte.length > 2) righe[1] = `${righe[1]}…`;
    const testoEl = svg('text', { y: p.y + p.h / 2 - (righe.length - 1) * 6 });
    if (id === 'e') {
      testoEl.setAttribute('x', p.x + LARGO / 2);
      testoEl.setAttribute('text-anchor', 'middle');
      testoEl.setAttribute('y', p.y - 8);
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
    const premi = () => {
      const tipo = id === 'e' ? 'edificio' : id.startsWith('f:') ? 'fonte' : 'tema';
      const gia = stato.scelto?.id === id;
      stato.scelto = gia ? null : { tipo, id, valore: id === 'e' ? String(stato.fid) : id.slice(2) };
      disegna();
      scheda();
    };
    gruppo.addEventListener('click', premi);
    gruppo.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); premi(); }
    });
    radice.append(gruppo);
  });

  tela.replaceChildren(radice);
  if (stato.vista === 'elenco') disegnaElenco();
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

function scheda() {
  const schedaEl = $('#fascicolo');
  schedaEl.replaceChildren();
  if (!stato.record) return;

  if (stato.scelto) {
    const { tipo, id } = stato.scelto;
    if (tipo === 'fonte') return schedaFonte(id.slice(2), schedaEl);
    if (tipo === 'tema') return schedaTema(id.slice(2), schedaEl);
    if (tipo === 'edificio') return schedaEdificio(schedaEl);
  }
  return schedaEdificio(schedaEl);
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

/* ---------------------------------------------------------------- legenda */

function legenda() {
  const el = $('#flussi-legenda');
  el.replaceChildren();
  if (!stato.record) { el.hidden = true; return; }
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

  el.append(bloccoFonti, bloccoAffid);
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
    const url = new URL(location.href);
    url.searchParams.set('fid', String(n));
    history.replaceState(null, '', url);
    $('#flussi-messaggio').hidden = true;
    $('#flussi-tela').hidden = false;
    legenda();
    disegna();
    scheda();
    $('#flussi-tela').hidden = stato.vista === 'elenco';
    $('#flussi-elenco').hidden = stato.vista !== 'elenco';
    if (stato.vista === 'elenco') disegnaElenco();
  } catch (errore) {
    $('#flussi-messaggio').hidden = false;
    $('#flussi-messaggio').replaceChildren(
      crea('h2', null, 'Non riesco ad aprire l\'edificio'),
      crea('p', 'flussi-errore', errore.message ?? String(errore)),
      crea('p', null, 'Riprova con un numero diverso o scegli un esempio.'),
    );
    $('#flussi-legenda').hidden = true;
    $('#flussi-tela').hidden = true;
    $('#flussi-elenco').hidden = true;
  }
}

function mostraElenco(si) {
  stato.vista = si ? 'elenco' : 'grafo';
  $('#flussi-vista-elenco').setAttribute('aria-pressed', String(si));
  if (!stato.record) return;
  $('#flussi-tela').hidden = si;
  $('#flussi-elenco').hidden = !si;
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
  $('#flussi-vista-elenco').addEventListener('click', () => mostraElenco(stato.vista !== 'elenco'));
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
  const fid = new URL(location.href).searchParams.get('fid');
  if (fid) apri(fid);
}
