// Card dei numeri sulla mappa, solo desktop: il riepilogo generale e una card per ogni strato acceso. Contano ciò
// che sta nell'area di mappa visibile (e nella zona scelta, se c'è), dalle posizioni precalcolate di
// dati/territorio/vista.json, mai dalle feature disegnate (cambiano con zoom e tile). Residenti e stranieri di una
// parte di UPL sono stimati in proporzione agli edifici visibili. Uno strato senza conteggio ha solo il nome.
// La «×» di una card spegne lo strato; quella in fondo nasconde le card (scelta in localStorage).
import { t, localeIntl } from './i18n.js';
import { LIVELLI, nomeBreve } from './zone.js';
import { stato, oggi, anniBruciati } from '../layers/terre-bruciate-regole.js';

export const CHIAVE_CARD = 'dt-card-statistiche';
export const CHIAVE_VERSO = 'dt-card-verso'; // 'o' = nastro orizzontale; altrimenti pannello verticale
export const DESKTOP = '(min-width: 1000px)';

const decimale = v => Math.round(v * 10) / 10;

const CARD = {
  residenti: ({ popolazione: p }) => p && { valore: p.res23, nota: p.res21 ? { chiave: 'variazione', valore: decimale(((p.res23 - p.res21) / p.res21) * 100) } : null },
  stranieri: ({ popolazione: p }) => p && { valore: p.str23, nota: p.res23 ? { chiave: 'quota', valore: decimale((p.str23 / p.res23) * 100) } : null },
  // scuole, monumenti e colonnine compaiono solo con il loro strato acceso
  edifici: ({ edifici: e }) => e && { valore: e.n, nota: e.circ ? { chiave: e.circ === 1 ? 'circoscrizione' : 'circoscrizioni', valore: e.circ } : null },
};

// Con la scheda aperta resta solo la testata con la zona, salvo richiesta.
export const ridotto = (schedaAperta, espansoInSessione) => schedaAperta && !espansoInSessione;

// Espanso mentre la scheda è aperta, «nascondi» torna al ridotto: la preferenza salvata non si tocca.
export const azioneNascondi = (schedaAperta, espansoInSessione) => (schedaAperta && espansoInSessione ? 'riduci' : 'chiudi');

export const datiZona = (dati, { livello, chiave }) => (livello === '' ? dati.zone.citta : dati.zone[livello]?.[chiave]);

const CONFINI = { circoscrizioni: 1, quartieri: 2, upl: 3 }; // parti della chiave UPL «Circ|Quartiere|UPL»
// i confini non hanno un numero utile («Circoscrizioni 1»): niente card
export const senzaConfini = strati => strati.filter(s => !(s.id in CONFINI));
const POPOLAZIONE = ['coropletico', 'trend-popolazione'];
const EDIFICI = ['edificato', 'edifici3d', 'edifici-foto'];
const TERRE = 'terre-bruciate';
const RICORRENZA = 'terre-bruciate-ricorrenza';

// Strati contati da vista-aree.json: superfici, lunghezze, conteggi, elementi distinti e medie.
const AREE = ['geo_rischio', 'geo_pericolosita', 'geo_siti', 'dissesti_attivita', 'dissesti_tipologia', 'idraulica_rischio',
  'idraulica_pericolosita', 'idraulica_siti', 'coste_pericolosita', 'coste_rischio', 'catasto', 'civici', 'immobili', 'omi', 'prg', 'vincoli',
  'amap-distretti', 'sezioni', 'isole-calore', 'camminabilita', 'strade-pendenza', 'strade-accessibilita', 'strade-sensi', 'sicurezza-incidenti',
  'strade-incidenti', 'sicurezza-pericolose', 'trasporto-bus', 'trasporto-tram', 'trasporto-metro', 'pendolarismo'];

// Il numero di uno strato per ciò che si vede nella zona; per le somme con classi, le più estese per prime.
export function contaAree(aree, id, zona, visibile) {
  const strato = aree.strati[id];
  if (!strato) return null;
  if (strato.modo === 'fisso') return { valore: strato.valore, unita: strato.unita, classi: [] };
  const dentro = aree.upl.map(k => nellaZona(k, zona));
  const righe = strato.righe.filter(([x, y, u]) => dentro[u] && visibile(x, y));
  if (strato.modo === 'distinti') return { valore: new Set(righe.map(r => r[4])).size, unita: strato.unita, classi: [] };
  const totale = i => righe.reduce((a, r) => a + r[i], 0);
  if (strato.modo === 'media') {
    const peso = totale(5);
    return peso ? { valore: Math.round((totale(3) / peso) * 10) / 10, unita: strato.unita, classi: [] } : null;
  }
  const somme = strato.classi.map(() => 0);
  for (const r of righe) somme[r[4]] += r[3];
  return {
    valore: Math.round(totale(3)),
    unita: strato.unita,
    classi: strato.classi.length > 1
      ? strato.classi.map((nome, i) => [nome, Math.round(somme[i])]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
      : [],
  };
}

// Particelle percorse dal fuoco in più di un anno.
export const ricorrenti = (terre, rif) => new Set(Object.entries(terre.particelle)
  .filter(([, p]) => anniBruciati(p.incendi, terre.incendi, rif).length > 1).map(([id]) => id));

function nellaZona(chiave, { livello, chiave: scelta }) {
  if (!livello) return true;
  const p = chiave.split('|');
  return livello === 'circ' ? p[0] === scelta : livello === 'quart' ? p[1] === scelta.split('|')[1] : chiave === scelta;
}

// Che cosa si vede: `visibile(lon, lat)` dice se un punto è sullo schermo.
// Restituisce i numeri generali (stessa forma delle zone di zone-statistiche.json) e conta(strato).
export function inVista(vista, statistiche, zona, visibile) {
  const dentro = vista.upl.map(k => nellaZona(k, zona));
  const scelto = ([x, y, u]) => dentro[u] && visibile(x, y);
  const totali = vista.upl.map(() => 0);
  const viste = vista.upl.map(() => 0);
  for (const cella of vista.edifici) {
    totali[cella[2]] += cella[3];
    if (scelto(cella)) viste[cella[2]] += cella[3];
  }
  const pop = { res23: 0, res21: 0, str23: 0 };
  let stima = false;
  vista.upl.forEach((chiave, u) => {
    const p = statistiche.zone.upl[chiave]?.popolazione;
    if (!p || !viste[u]) return;
    const quota = viste[u] / totali[u];
    if (quota < 1) stima = true;
    for (const k of Object.keys(pop)) pop[k] += p[k] * quota;
  });
  for (const k of Object.keys(pop)) pop[k] = Math.round(pop[k]);
  const quanti = id => vista.strati[id].filter(scelto).length;
  // quante parti (circoscrizioni, quartieri, UPL) hanno edifici sullo schermo
  const nomiVisti = id => new Set(vista.upl.filter((_, u) => viste[u]).map(k => k.split('|').slice(0, CONFINI[id]).slice(-1)[0])).size;
  const numeri = {
    popolazione: pop,
    edifici: { n: viste.reduce((a, b) => a + b, 0), circ: nomiVisti('circoscrizioni') },
  };
  return {
    numeri,
    stima,
    conta(id) {
      if (vista.strati[id]) return { valore: quanti(id), unita: id.startsWith('luoghi-osm-') ? 'luoghi' : id };
      if (id in CONFINI) return { valore: nomiVisti(id), unita: id };
      if (POPOLAZIONE.includes(id)) return { valore: pop.res23, unita: 'residenti', nota: CARD.residenti(numeri).nota, stima };
      return EDIFICI.includes(id) ? { valore: numeri.edifici.n, unita: 'edifici', nota: CARD.edifici(numeri).nota } : null;
    },
  };
}

// Particelle con divieto di edificazione alla data `rif` (dati di terre-bruciate.json).
export const conDivieto = (terre, rif) => new Set(Object.entries(terre.particelle)
  .filter(([, p]) => stato(p.incendi, terre.incendi, rif) === 'edificazione').map(([id]) => id));

const DOPPIONI = { residenti: POPOLAZIONE, edifici: EDIFICI };
export const senzaDoppioni = (card, accesi) => card.filter(c => !(DOPPIONI[c.id] ?? [c.id]).some(id => accesi.includes(id)));

export function modelloCard(zona) {
  if (!zona) return [];
  return Object.entries(CARD).flatMap(([id, calcola]) => {
    const c = calcola(zona);
    return c ? [{ id, ...c }] : [];
  });
}

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = testo;
  return e;
}

const numero = (v, opzioni) => new Intl.NumberFormat(localeIntl(), { useGrouping: 'always', maximumFractionDigits: 1, ...opzioni }).format(v);

function testoNota({ chiave, valore }) {
  const n = numero(valore, chiave === 'variazione' ? { signDisplay: 'exceptZero' } : {});
  return t(`card.nota.${chiave}`, { n });
}

const svg = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONE = {
  chiudi: svg('M6 6l12 12M18 6 6 18'),
  su: svg('M5 15l7-7 7 7'),
  giu: svg('M5 9l7 7 7-7'),
  sinistra: svg('M15 5l-7 7 7 7'),
  destra: svg('M9 5l7 7-7 7'),
  inRiga: svg('M3 8h18v8H3zM9 8v8M15 8v8'),
  inColonna: svg('M8 3h8v18H8zM8 9h8M8 15h8'),
  nascondi: svg('M5 15l7-7 7 7'),
  numeri: svg('M5 20V11M12 20V4M19 20v-6'),
};

// L'unità si scrive solo se aggiunge qualcosa al titolo («Scuole · 81 scuole» no, «Rischio · 1.186 ettari» sì).
export const unitaUtile = (titolo, unita) => (unita && !titolo.toLowerCase().includes(unita.toLowerCase()) ? unita : '');

// Trascinare l'elenco col mouse (il dito scorre già da sé); i pulsanti restano cliccabili.
function collegaTrascinamento(fila, verso) {
  let inizio = null;
  const fine = () => { inizio = null; fila.classList.remove('trascina'); };
  fila.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('button')) return;
    const a = verso();
    inizio = { a, da: e[a.punto], scroll: fila[a.pos] };
    e.preventDefault(); // niente selezione del testo
    fila.setPointerCapture?.(e.pointerId);
    fila.classList.add('trascina');
  });
  fila.addEventListener('pointermove', e => { if (inizio) fila[inizio.a.pos] = inizio.scroll - (e[inizio.a.punto] - inizio.da); });
  fila.addEventListener('pointerup', fine);
  fila.addEventListener('pointercancel', fine);
}

// Nomi delle proprietà da usare secondo il verso dell'elenco. Il nastro orizzontale parte da destra (row-reverse):
// scrollLeft va da 0 a valori negativi, `segno` dice da che parte si va avanti e `inizio` dove sta la zona.
export const asse = orizzontale => (orizzontale
  ? { punto: 'clientX', pos: 'scrollLeft', vista: 'clientWidth', tutto: 'scrollWidth', lato: 'left', inizio: 'right', segno: -1, fisso: 'offsetWidth' }
  : { punto: 'clientY', pos: 'scrollTop', vista: 'clientHeight', tutto: 'scrollHeight', lato: 'top', inizio: 'top', segno: 1, fisso: 'offsetHeight' });

const PERCORSI = {
  statistiche: 'territorio/zone-statistiche.json',
  vista: 'territorio/vista.json',
  terre: 'terre-bruciate/terre-bruciate.json',
  aree: 'territorio/vista-aree.json',
};

// `contenitore` = #card-statistiche; `accesi` restituisce [{ id, nome, spegni }]; `carica(percorso)` il JSON.
// Ogni file si scarica solo quando serve a una card. Fuori dal desktop non scarica nulla.
export function collegaCardStatistiche({ contenitore, zona, accesi, visibile, carica, storage = null, desktop = window.matchMedia(DESKTOP), scheda = null }) {
  let corrente = zona;
  const dati = {};
  const inCorso = {};
  let chiuse = false;
  const insiemi = {};
  let orizzontale = false;
  let espanso = false; // vale finché la scheda resta aperta: non si salva
  const schedaAperta = () => !!scheda && !scheda.hidden && !scheda.classList.contains('collassato');
  try { chiuse = storage?.getItem(CHIAVE_CARD) === '0'; orizzontale = storage?.getItem(CHIAVE_VERSO) === 'o'; } catch { /* storage bloccato */ }
  const verso = () => asse(orizzontale);

  function imposta(v) {
    chiuse = v;
    try { storage?.setItem(CHIAVE_CARD, v ? '0' : '1'); } catch { /* vale la sessione */ }
    disegna();
  }

  function cambiaVerso() {
    orizzontale = !orizzontale;
    try { storage?.setItem(CHIAVE_VERSO, orizzontale ? 'o' : 'v'); } catch { /* vale la sessione */ }
    lista.scrollTop = lista.scrollLeft = 0;
    contenitore.replaceChildren(); // chi osserva il contenitore (chip-barra) ricalcola il posto
    contenitore.style.top = contenitore.style.right = '';
    disegna();
  }

  function pulsante(classe, testo, etichetta, azione) {
    const b = el('button', classe, testo);
    b.type = 'button';
    if (etichetta) { b.setAttribute('aria-label', etichetta); b.title = etichetta; }
    b.addEventListener('click', azione);
    return b;
  }

  // se un file non arriva la card resta senza numero; al prossimo cambio si riprova
  function richiedi(nome) {
    if (dati[nome] || inCorso[nome]) return;
    inCorso[nome] = carica(PERCORSI[nome])
      .then(d => { dati[nome] = d; disegna(); })
      .catch(() => {})
      .finally(() => { delete inCorso[nome]; });
  }

  // Una voce del nastro: titolo, numero con la sua unità, una riga di dettaglio (con la barra delle classi).
  function corpo(classe, titolo, valore, { unita = '', dettaglio = '', classi = [], spegni = null } = {}) {
    const li = el('li', classe);
    const testa = el('div', 'card-stat-testa');
    testa.append(el('span', 'card-stat-nome', titolo));
    testa.title = titolo;
    if (spegni) {
      const x = pulsante('card-stat-chiudi', '', t('pannello.spegni', { nome: titolo }), spegni);
      x.innerHTML = ICONE.chiudi;
      testa.append(x);
    }
    const riga = el('div', 'card-stat-riga');
    if (valore != null) riga.append(el('span', 'card-stat-valore', numero(valore)));
    const u = unitaUtile(titolo, unita);
    if (u) riga.append(el('span', 'card-stat-unita', u));
    li.append(testa, riga);
    const totale = classi.reduce((a, [, n]) => a + n, 0);
    if (classi.length > 1 && totale) {
      const barra = el('span', 'card-stat-barra');
      barra.setAttribute('aria-hidden', 'true');
      classi.slice(0, 5).forEach(([, n], i) => {
        const pezzo = el('i');
        pezzo.style.flexGrow = String(n);
        pezzo.style.opacity = String(1 - i * 0.2);
        barra.append(pezzo);
      });
      li.append(barra);
    }
    // a parole solo le quattro classi più estese; l'elenco intero sta nel suggerimento
    const tutte = classi.map(([c, n]) => `${c}: ${numero(n)}`);
    const testo = classi.length ? tutte.slice(0, 4).join(' · ') : dettaglio;
    if (testo) {
      const nota = el('span', 'card-stat-nota', testo);
      nota.title = tutte.length ? tutte.join(' · ') : testo;
      li.append(nota);
    }
    return li;
  }

  const nomeConStima = (nome, stima) => (stima ? `${nome} (${t('card.stima')})` : nome);

  function contaTerre(id) {
    richiedi('terre');
    if (!dati.terre) return null;
    insiemi[id] ??= (id === TERRE ? conDivieto : ricorrenti)(dati.terre, oggi());
    const dentro = dati.vista.upl.map(k => nellaZona(k, corrente));
    return { valore: dati.vista.terre.filter(([x, y, u, p]) => insiemi[id].has(p) && dentro[u] && visibile(x, y)).length, unita: id };
  }

  function contaStratoAree(id) {
    richiedi('aree');
    return dati.aree ? contaAree(dati.aree, id, corrente, visibile) : null;
  }

  function cardStrato(vista, { id, nome, spegni }) {
    const m = AREE.includes(id) ? contaStratoAree(id) : !vista ? null : id === TERRE || id === RICORRENZA ? contaTerre(id) : vista.conta(id);
    return corpo('card-stat card-stat--strato', nome, m?.valore, {
      unita: m ? nomeConStima(t(`card.u.${m.unita}`), m.stima) : '', dettaglio: m?.nota ? testoNota(m.nota) : '', classi: m?.classi ?? [], spegni,
    });
  }

  // i numeri generali della vista, sempre; non ripete quello che dà già la card di uno strato acceso
  function riepilogo(vista, strati) {
    if (!vista) return [];
    return senzaDoppioni(modelloCard(vista.numeri), strati.map(x => x.id))
      .map(c => corpo('card-stat', t(`card.${c.id}`), c.valore, { dettaglio: c.nota ? testoNota(c.nota) : '' }));
  }

  const lista = el('ul', 'card-stat-lista');
  const scorriDi = segno => () => {
    const a = verso();
    lista.scrollBy({ [a.lato]: segno * a.segno * lista[a.vista] * 0.8, behavior: 'smooth' });
  };
  const indietro = pulsante('card-stat-freccia card-stat-freccia--indietro', '', t('card.indietro'), scorriDi(-1));
  const avanti = pulsante('card-stat-freccia card-stat-freccia--avanti', '', t('card.avanti'), scorriDi(1));
  // le frecce compaiono solo dal lato in cui c'è ancora qualcosa da vedere
  function aggiornaFrecce() {
    const a = verso();
    const percorso = Math.abs(lista[a.pos]);
    indietro.hidden = percorso <= 1;
    avanti.hidden = percorso >= lista[a.tutto] - lista[a.vista] - 1;
    indietro.style.top = indietro.style.right = '';
    indietro.style[a.inizio] = `${Math.max(0, (lista.firstElementChild?.[a.fisso] ?? 0) - 12)}px`; // i18n-ok: CSS; dopo la zona, che resta ferma
  }

  function disegna() {
    if (!desktop.matches) { contenitore.hidden = true; return; }
    if (chiuse) {
      const apri = pulsante('card-stat-apri', '', t('card.apri'), () => imposta(false));
      apri.innerHTML = ICONE.numeri;
      contenitore.replaceChildren(apri);
      contenitore.hidden = false;
      return;
    }
    const piccolo = ridotto(schedaAperta(), espanso);
    const strati = piccolo ? [] : senzaConfini(accesi());
    richiedi('statistiche');
    richiedi('vista');
    const vista = dati.statistiche && dati.vista ? inVista(dati.vista, dati.statistiche, corrente, visibile) : null;
    const voci = piccolo ? [] : [...riepilogo(vista, strati), ...strati.map(x => cardStrato(vista, x))];
    const nome = corrente.livello && LIVELLI.includes(corrente.livello) ? nomeBreve(corrente.livello, corrente.chiave) : t('analisi.radice');
    const zonaEl = el('li', 'card-stat card-stat--zona');
    const riduce = azioneNascondi(schedaAperta(), espanso) === 'riduci';
    const nascondi = pulsante('card-stat-nascondi', '', t(riduce ? 'card.riduci' : 'card.chiudi'), () => {
      if (riduce) { espanso = false; disegna(); } else imposta(true);
    });
    nascondi.innerHTML = orizzontale ? ICONE.destra : ICONE.nascondi; // si richiude verso la zona
    const testi = el('div', 'card-stat-testi');
    testi.append(el('strong', null, nome), el('span', 'card-stat-ambito', t(vista?.stima ? 'card.vista.stima' : 'card.vista')));
    const gira = pulsante('card-stat-nascondi', '', t(orizzontale ? 'card.verticale' : 'card.orizzontale'), cambiaVerso);
    gira.innerHTML = orizzontale ? ICONE.inColonna : ICONE.inRiga;
    if (piccolo) {
      const espandi = pulsante('card-stat-nascondi', '', t('card.apri'), () => { espanso = true; disegna(); });
      espandi.innerHTML = orizzontale ? ICONE.sinistra : ICONE.giu;
      zonaEl.append(testi, espandi);
    } else zonaEl.append(testi, gira, nascondi);
    contenitore.classList.toggle('card-orizzontale', orizzontale);
    indietro.innerHTML = orizzontale ? ICONE.destra : ICONE.su;
    avanti.innerHTML = orizzontale ? ICONE.sinistra : ICONE.giu;
    lista.replaceChildren(zonaEl, ...voci);
    if (lista.parentNode !== contenitore) contenitore.replaceChildren(indietro, lista, avanti);
    contenitore.hidden = !piccolo && voci.length === 0;
    aggiornaFrecce();
    if (piccolo) indietro.hidden = avanti.hidden = true;
  }

  desktop.addEventListener?.('change', disegna);
  if (scheda && typeof MutationObserver === 'function') {
    let prima = schedaAperta();
    new MutationObserver(() => {
      const ora = schedaAperta();
      if (ora === prima) return;
      prima = ora;
      if (!ora) espanso = false;
      disegna();
    }).observe(scheda, { attributes: true, attributeFilter: ['hidden', 'class'] });
  }
  collegaTrascinamento(lista, verso);
  // la rotella verticale scorre anche il nastro orizzontale
  contenitore.addEventListener('wheel', e => {
    if (!orizzontale || lista.scrollWidth <= lista.clientWidth) return;
    e.preventDefault();
    lista.scrollLeft += e.deltaY ? -e.deltaY : e.deltaX; // rotella in giù = avanti, cioè verso sinistra
  }, { passive: false });
  lista.addEventListener('scroll', aggiornaFrecce, { passive: true });
  if (typeof ResizeObserver === 'function') new ResizeObserver(aggiornaFrecce).observe(lista);
  disegna();
  return { suCambioZona(z) { corrente = z; disegna(); }, aggiorna: disegna };
}
