// Disegno della scheda del luogo: righe, gruppi, accordion, link e intestazione di sezione (con l'interruttore «Mappa»).
import { separaMancanti, dividiDettaglio, valoreLungo, MANCANTE } from './scheda-modello.js';
import { svgIcona } from './icone.js';
import { collegamento } from './url-sicuro.js';
import { t as tr, tl } from './i18n.js';

export function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = tl(testo); // testi del modello dati: italiani nel codice, tradotti qui (vedi tl)
  return e;
}

// Icona SVG inline della sezione: decorativa, nascosta ai lettori di schermo
export function icona(nome) {
  const i = el('span', 'scheda-icona');
  i.dataset.icona = nome;
  i.innerHTML = svgIcona(nome, 16);
  return i;
}

function disegnaRiga(r) {
  const riga = el('div', 'scheda-riga');
  if (r.url) { // etichetta-collegamento (es. scheda di un ufficio sul sito del Comune); il valore va a capo
    const et = el('span', 'scheda-et');
    const a = el('a', null, tl(r.etichetta));
    collegamento(a, r.url);
    et.append(a);
    riga.append(et);
    riga.classList.add('scheda-riga--lunga');
    if (r.valore) riga.append(el('span', 'scheda-val scheda-val--nota', r.valore));
    return riga;
  }
  riga.append(el('span', 'scheda-et', tl(r.etichetta)));
  if (r.barra != null) { // barra 0–1 tra etichetta e valore (es. compattezza del lotto)
    const traccia = el('span', 'scheda-barra'), riempi = el('i');
    riempi.style.width = `${Math.min(Math.max(r.barra, 0), 1) * 100}%`;
    traccia.append(riempi);
    riga.append(traccia);
  }
  if (r.tel) { // numero di telefono: su telefono un tocco apre la tastiera di chiamata con il numero già composto, altrove resta testo
    const cifre = String(r.tel).replace(/[^\d+]/g, '');
    const chiamabile = cifre && globalThis.matchMedia?.('(pointer: coarse)')?.matches;
    const n = el(chiamabile ? 'a' : 'span', `scheda-val scheda-badge-tinta scheda-badge-pieno scheda-tel`, r.valore);
    if (r.colore) n.style.setProperty('--tinta', r.colore);
    if (chiamabile) {
      n.href = `tel:${cifre}`;
      n.setAttribute('aria-label', `${tr('scheda.chiama')} ${r.valore}`);
    }
    riga.append(n);
    return riga;
  }
  if (r.urlValore) { // il valore stesso è il collegamento (es. CUP → scheda del progetto su OpenCUP)
    const a = el('a', r.colore ? `scheda-val scheda-badge-tinta${r.pieno ? ' scheda-badge-pieno' : ''}` : 'scheda-val', r.valore);
    if (r.colore) a.style.setProperty('--tinta', r.colore); // badge cliccabile
    collegamento(a, r.urlValore);
    riga.append(a);
    return riga;
  }
  if (r.filtro) { // il valore è un filtro: un clic lo propone al layer (evento `dt:filtro`), un secondo clic lo toglie
    const b = el('button', 'scheda-val scheda-filtro', r.valore);
    b.type = 'button';
    b.title = tr('scheda.filtro.titolo');
    b.addEventListener('click', () => document.dispatchEvent(new CustomEvent('dt:filtro', { detail: r.filtro })));
    riga.append(b);
    if (valoreLungo(r.valore)) riga.classList.add('scheda-riga--lunga');
    return riga;
  }
  if (r.colore) { // valore a badge con tinta propria (es. PEBA: livello, rilevanza, codice del gruppo)
    const badge = el('span', 'scheda-val scheda-badge-tinta', r.valore);
    badge.style.setProperty('--tinta', r.colore);
    riga.append(badge);
    return riga;
  }
  if (r.classe) {
    const { valore, dettaglio } = dividiDettaglio(r.valore);
    const badge = el('span', 'scheda-val scheda-badge scheda-badge--c' + r.classe);
    badge.title = tr('scheda.classe', { classe: r.classe });
    badge.append(el('span', 'scheda-badge-num', String(r.classe)), ` ${tl(valore)}`);
    riga.append(badge);
    if (dettaglio) riga.append(el('span', 'scheda-dettaglio', dettaglio));
  } else {
    riga.append(el('span', 'scheda-val', r.valore));
    if (valoreLungo(r.valore)) riga.classList.add('scheda-riga--lunga');
  }
  return riga;
}

// Gruppo con `evidenzia` (es. un vincolo del PRG): passando o toccando il gruppo, chi disegna quel layer ne mostra l'area in mappa
// (evento `scheda:evidenzia-gruppo`, detail = `evidenzia` o null). Il tocco lo tiene fisso, un secondo tocco lo toglie.
let gruppoFisso = null;
const evidenziaGruppo = detail => document.dispatchEvent(new CustomEvent('scheda:evidenzia-gruppo', { detail }));
document.addEventListener('scheda:chiusa', () => { gruppoFisso = null; });

function rendiEvidenziabile(box, g) {
  box.classList.add('scheda-gruppo--evidenziabile');
  box.evidenziaDati = g.evidenzia;
  box.tabIndex = 0;
  box.setAttribute('aria-pressed', 'false');
  const mostra = () => evidenziaGruppo(g.evidenzia);
  const ripristina = () => evidenziaGruppo(gruppoFisso?.isConnected ? gruppoFisso.evidenziaDati : null);
  const alterna = () => {
    const fisso = gruppoFisso === box;
    if (gruppoFisso) gruppoFisso.setAttribute('aria-pressed', 'false');
    gruppoFisso = fisso ? null : box;
    box.setAttribute('aria-pressed', String(!fisso));
    if (fisso) ripristina(); else mostra();
  };
  box.addEventListener('mouseenter', mostra);
  box.addEventListener('mouseleave', ripristina);
  box.addEventListener('focus', mostra);
  box.addEventListener('blur', ripristina);
  box.addEventListener('click', alterna);
  box.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alterna(); } });
}

function disegnaGruppo(g) {
  const box = el('div', 'scheda-gruppo');
  if (g.esteso) box.classList.add('scheda-esteso');
  if (g.evidenzia) rendiEvidenziabile(box, g);
  if (g.titolo) box.append(el('h4', null, tl(g.titolo)));
  const { presenti, mancanti } = separaMancanti(g.righe);
  for (const r of presenti) box.append(disegnaRiga(r));
  if (mancanti.length) box.append(el('p', 'scheda-mancanti', tr('scheda.nonDisponibili', { elenco: mancanti.map(tl).join(', ') })));
  if (g.griglia?.length) {
    const griglia = el('div', 'scheda-griglia');
    for (const c of g.griglia) {
      const cella = el('div', 'scheda-cella');
      cella.append(el('div', 'scheda-cella-val', c.valore), el('div', 'scheda-cella-chiave', tl(c.chiave)));
      griglia.append(cella);
    }
    box.append(griglia);
  }
  return box;
}

// Mappa piccola e quadrata fatta di tessere raster, con un puntino al centro; il clic apre la mappa grande in un'altra pagina.
function disegnaMiniatura(m, titolo) {
  const a = el('a', 'scheda-mini');
  a.href = m.href;
  a.target = '_blank';
  a.rel = 'noopener';
  a.title = tr('scheda.apriMappa');
  a.setAttribute('aria-label', `${tr('scheda.apriMappa')}: ${tl(titolo)}`);
  a.style.setProperty('--alt', `${m.altezza}px`);
  const tele = el('span', 'scheda-mini-tele'); // largo `larghezza`, centrato: se la scheda è più stretta si ritaglia ai lati e il punto resta al centro
  tele.style.cssText = `width:${m.larghezza}px;margin-left:-${m.larghezza / 2}px`;
  for (const tessera of m.tessere) {
    const img = el('img');
    img.src = tessera.url;
    img.alt = '';
    img.loading = 'lazy';
    img.draggable = false;
    img.style.cssText = `left:${tessera.x}px;top:${tessera.y}px`;
    tele.append(img);
  }
  a.append(tele, el('i', 'scheda-mini-punto'), el('span', 'scheda-mini-attr', m.attribuzione));
  return a;
}

export function disegnaAccordion(a) {
  const radice = el('details', 'scheda-acc');
  if (a.aperto) radice.open = true;
  const riassunto = el('summary');
  if (a.icona) riassunto.append(icona(a.icona));
  riassunto.append(tl(a.riassunto));
  radice.append(riassunto);
  if (a.suggerimento) radice.append(el('p', 'scheda-suggerimento', tl(a.suggerimento)));
  for (const e of a.elementi) {
    const tipo = el('details', 'scheda-tipo');
    const sommario = el('summary');
    sommario.append(el('span', 'scheda-tipo-nome', tl(e.titolo)));
    if (e.stato) sommario.append(el('em', 'scheda-tipo-stato', e.stato));
    if (e.anteprima) sommario.append(el('span', 'scheda-tipo-anteprima', e.anteprima));
    tipo.append(sommario);
    if (e.strato) tipo.dataset.strato = e.strato;
    for (const r of e.righe) tipo.append(disegnaRiga(r));
    if (e.dinamico) tipo.append(e.dinamico()); // contenuto costruito dal layer dentro la tipologia (es. grafico OMI)
    if (e.miniatura) tipo.addEventListener('toggle', () => { if (tipo.open && !tipo.querySelector('.scheda-mini')) tipo.append(disegnaMiniatura(e.miniatura, e.titolo)); }); // le tessere si scaricano solo all'apertura
    radice.append(tipo);
  }
  return radice;
}

function disegnaLink(l) {
  const a = el('a', 'scheda-link');
  if (l.primario) a.classList.add('scheda-link-primario');
  collegamento(a, l.url);
  if (l.suggerimento) a.title = tl(l.suggerimento);
  const testo = el('span');
  if (l.icona) testo.append(icona(l.icona));
  testo.append(tl(l.testo));
  a.append(testo);
  if (l.etichetta) a.append(el('span', 'scheda-link-et', tl(l.etichetta)));
  return a;
}

const BREVI = [[/^Particella catastale/i, 'Catasto'], [/^Zonizzazione/i, 'PRG'], [/^Quotazioni OMI/i, 'OMI'], [/^Sezione di censimento/i, 'Censimento'], [/^Terreno/i, 'Terreno']];
function titoloBreve(t) {
  const m = BREVI.find(([re]) => re.test(t));
  return tl(m ? m[1] : t.replace(/\s*\(.*\)\s*$/, ''));
}

function riassunto(s) {
  const r = s.gruppi.flatMap(g => g.righe).find(x => x.valore && x.valore !== MANCANTE);
  if (!r) return '';
  const v = String(r.valore);
  return v.length > 26 ? v.slice(0, 25) + '…' : v;
}

// Interruttore «Mappa» nell'intestazione di una sezione: accende o spegne lo strato collegato. Passa dalla casella del
// pannello strati (`#strato-<id>`), unica fonte di verità, come fa la tab Argomenti.
export function sincronizzaStrato(b) {
  const origine = document.getElementById(`strato-${b.dataset.strato}`);
  b.hidden = !origine;
  b.disabled = !!origine?.disabled;
  b.setAttribute('aria-pressed', String(!!origine?.checked));
  b.title = origine?.disabled ? origine.title : origine?.checked ? tr('scheda.nascondiStrato') : tr('scheda.mostraStrato');
}

// strati accesi da un interruttore della scheda: si spengono quando la scheda si chiude
export const acceseDaScheda = new Set();

export function spegniStratiDaScheda() {
  for (const id of acceseDaScheda) {
    const origine = document.getElementById(`strato-${id}`);
    if (!origine?.checked) continue;
    origine.checked = false;
    origine.dispatchEvent(new Event('change', { bubbles: true }));
  }
  acceseDaScheda.clear();
}

// `vai` (JSON in data-vai della sezione): oggetto da raggiungere in mappa quando l'interruttore accende lo strato
export function creaInterruttoreStrato(id, vai = null) {
  const b = el('button', 'scheda-strato', tr('scheda.mappa'));
  b.type = 'button';
  b.dataset.strato = id;
  b.addEventListener('click', () => {
    const origine = document.getElementById(`strato-${id}`);
    if (!origine || origine.disabled) return;
    origine.checked = !origine.checked;
    acceseDaScheda[origine.checked ? 'add' : 'delete'](id);
    origine.dispatchEvent(new Event('change', { bubbles: true }));
    if (origine.checked && vai) document.dispatchEvent(new CustomEvent('scheda:vai-particella', { detail: vai }));
  });
  sincronizzaStrato(b);
  return b;
}

// Badge «Bordi» accanto a «Mappa»: porta in mappa l'oggetto della sezione (`vai`) e ne evidenzia il contorno, anche a strato già acceso
export function creaPulsanteBordi(vai) {
  const b = el('button', 'scheda-strato scheda-bordi', tr('scheda.bordi'));
  b.type = 'button';
  b.title = tr('scheda.bordiTitolo');
  b.addEventListener('click', () => document.dispatchEvent(new CustomEvent('scheda:vai-particella', { detail: vai })));
  return b;
}

// Switch «Dettagli» delle card con informazioni di approfondimento (gruppi `esteso`): spento = vista semplice, solo l'essenziale.
// Vale per tutte le card aperte e si ricorda tra una scheda e l'altra; la stampa e il PDF mostrano sempre tutto.
const CHIAVE_DETTAGLI = 'scheda-dettagli';
const leggiDettagli = () => { try { return localStorage.getItem(CHIAVE_DETTAGLI) !== '0'; } catch { return true; } }; // acceso finché l'utente non lo spegne
function applicaDettagli(acceso) {
  document.documentElement.dataset.schedaVista = acceso ? 'dettagliata' : 'semplice';
  for (const b of document.querySelectorAll('.scheda-dettagli')) b.setAttribute('aria-checked', String(acceso));
}
export function creaInterruttoreDettagli() {
  const b = el('button', 'scheda-dettagli');
  b.type = 'button';
  b.setAttribute('role', 'switch');
  b.title = tr('scheda.dettagliTitolo');
  b.append(el('span', 'scheda-dettagli-testo', tr('scheda.dettagli')), el('i', 'scheda-dettagli-pallino'));
  b.setAttribute('aria-checked', String(leggiDettagli()));
  b.addEventListener('click', () => {
    const acceso = b.getAttribute('aria-checked') !== 'true';
    try { localStorage.setItem(CHIAVE_DETTAGLI, acceso ? '1' : '0'); } catch { /* storage non disponibile: vale per questa scheda */ }
    applicaDettagli(acceso);
  });
  applicaDettagli(leggiDettagli());
  return b;
}

export function disegnaSezione(s, i) {
  const titolo = el('h3');
  if (s.icona) titolo.append(icona(s.icona));
  titolo.append(tl(s.titolo));
  // badge a destra sulla riga del titolo, sotto di loro l'interruttore «Mappa» (aggiunto da scheda.js)
  const lato = el('div', 'scheda-sez-extra');
  for (const b of s.badges ?? (s.badge ? [s.badge] : [])) lato.append(el('span', 'scheda-tag', tl(b)));
  if (s.avviso) lato.append(el('span', 'scheda-tag scheda-tag--scomparso', tl(s.avviso.etichetta)));
  const corpo = [];
  if (s.avviso) corpo.push(el('p', 'scheda-avviso', tl(s.avviso.testo)));
  if (s.immagine) {
    const img = el('img', 'scheda-foto');
    img.src = s.immagine.url;
    img.alt = tl(s.immagine.alt);
    img.loading = 'lazy';
    img.addEventListener('error', () => img.remove());
    corpo.push(img);
  }
  if (s.testo) corpo.push(el('p', 'scheda-testo', tl(s.testo)));
  corpo.push(...s.gruppi.map(disegnaGruppo));
  if (s.miniatura) corpo.push(disegnaMiniatura(s.miniatura, s.titolo));
  if (s.dinamico) { // contenuto interattivo costruito dal layer (es. orari con selettore del giorno)
    const dinamico = s.dinamico();
    if (s.dinamicoEsteso) { const involucro = el('div', 'scheda-esteso'); involucro.append(dinamico); corpo.push(involucro); } else corpo.push(dinamico);
  }
  if (s.gruppi.some(g => g.esteso) || s.dinamicoEsteso) corpo.unshift(creaInterruttoreDettagli());
  if (s.accordion) corpo.push(disegnaAccordion(s.accordion));
  for (const l of [].concat(s.link ?? [])) corpo.push(disegnaLink(l));
  for (const n of s.nota?.split('\n') ?? []) corpo.push(el('p', 'scheda-nota', tl(n))); // più paragrafi separati da a capo
  for (const f of s.fonte?.split('\n') ?? []) corpo.push(el('p', 'scheda-nota scheda-fonte', tl(f)));

  const sezione = el('details', 'scheda-sez');
  sezione.open = s.aperta !== false;
  sezione.dataset.peso = s.peso;
  const sommario = el('summary');
  sommario.append(titolo, lato);
  const sunto = riassunto(s);
  if (sunto) sommario.append(el('span', 'scheda-riassunto', sunto));
  sezione.append(sommario, ...corpo);
  sezione.dataset.chiave = s.chiave;
  sezione.dataset.titolo = s.titolo;
  if (s.strato) sezione.dataset.strato = s.strato;
  if (s.vai) sezione.dataset.vai = JSON.stringify(s.vai);
  return sezione;
}
