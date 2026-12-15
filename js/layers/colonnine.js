import { urlDati } from '../core/config.js';
import { registraTooltipStrati, campioneTooltip } from '../core/tooltip.js';
import { occhio } from '../core/pannello.js';
import { filtroInsieme, voceFiltro } from '../core/legenda.js';
import { apriPopupScheda } from './popup-traffico.js';
import { modelloPopupColonnina, vociColonnine } from './scheda-colonnine.js';
import { graficiColonnine } from './colonnine-grafici.js';
import { applicaSnapshot, scaricaSnapshot } from './colonnine-live.js';
import { tl } from '../core/i18n.js';
import { registraFiltriChat } from '../core/filtri-chat.js';
import { registraBadge, layerBadge, espressioneBadge, stileBadge, simboloBadge } from '../core/icone-mappa.js';
import { EVENTO, combina, condizione } from '../core/filtro-zona-punti.js';

// Colonnine di ricarica di Palermo (dati/colonnine/colonnine.geojson, rigenerato ogni ora da un workflow dalla serie storica
// PalermoHub/evcharginglogsicilia). All'apertura lo stato si aggiorna dallo snapshot remoto: se non risponde resta quello del file.
const SRC = 'colonnine';
const ICONA = 'colonnine'; // in mappa ogni punto ha l'icona del tema nel colore dello stato (vedi core/icone-mappa.js)
const ALTRO = '#555';
const PUNTI = 'colonnine-punti';
const HIT = 'colonnine-hit';
const STATI = [['Disponibile', '#2b8a3e'], ['In ricarica', '#1971c2'], ['Non attiva', '#868e96']];
const CORRENTI = [['AC', 'Corrente alternata (AC, lenta)'], ['DC', 'Corrente continua (DC, veloce)']];

const dettagli = new Map(); // id -> proprietà
const geometrie = new Map();
const completo = p => dettagli.get(p.id) ?? p;
let mappa = null;
let aggiornato = '';
let legenda = null;
const accesi = { stato: new Set(STATI.map(([s]) => s)), corrente: new Set(CORRENTI.map(([c]) => c)) };

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = tl(testo);
  return e;
}

function dati() {
  return {
    type: 'FeatureCollection',
    features: [...dettagli].map(([id, p]) => ({ type: 'Feature', geometry: geometrie.get(id), properties: p })),
  };
}

function applicaFiltri() {
  const filtri = [
    filtroInsieme(['get', 'stato'], accesi.stato, STATI.length),
    filtroInsieme(['get', 'corrente'], accesi.corrente, CORRENTI.length),
  ].filter(Boolean);
  const filtro = combina(filtri.length ? ['all', ...filtri] : null, condizione('colonnine'));
  for (const id of [PUNTI, HIT]) mappa?.getLayer(id) && mappa.setFilter(id, filtro);
}

// Ogni filtro (stato, corrente) ha due caselle sincronizzate: nel pannello sotto la voce dello strato e nella legenda.
const caselle = new Map(); // «tipo:chiave» -> { pannello, legenda }

function impostaFiltro(tipo, chiave, acceso, origine) {
  acceso ? accesi[tipo].add(chiave) : accesi[tipo].delete(chiave);
  const c = caselle.get(`${tipo}:${chiave}`);
  if (c) for (const [dove, casella] of Object.entries(c)) if (dove !== origine && casella) casella.checked = acceso;
  applicaFiltri();
}

// Dal Chat bot: una sola voce accesa per il filtro, oppure tutte (le caselle di pannello e legenda seguono).
const TUTTE = { stato: STATI.map(([s]) => s), corrente: CORRENTI.map(([c]) => c) };
function soloFiltro(tipo, chiave) {
  for (const k of TUTTE[tipo]) impostaFiltro(tipo, k, k === chiave, null);
}
function tuttiFiltri() {
  for (const [tipo, chiavi] of Object.entries(TUTTE)) for (const k of chiavi) impostaFiltro(tipo, k, true, null);
}

registraFiltriChat('colonnine', {
  gruppi: [
    { tipo: 'stato', titolo: 'Stato', voci: [
      { chiave: 'Disponibile', nome: 'Disponibile', sinonimi: ['disponibili', 'libera', 'libere', 'libero', 'liberi', 'funzionanti', 'utilizzabili', 'available', 'free', 'working'] }, // i18n-ok: parole che l'utente può scrivere nel Chat bot
      { chiave: 'In ricarica', nome: 'In ricarica', sinonimi: ['occupata', 'occupate', 'occupato', 'occupati', 'utilizzata', 'utilizzate', 'in uso', 'usate', 'in carica', 'charging', 'in use', 'occupied', 'busy'] }, // i18n-ok: parole che l'utente può scrivere nel Chat bot
      { chiave: 'Non attiva', nome: 'Non attiva', sinonimi: ['non attive', 'non attivo', 'non attivi', 'spenta', 'spente', 'guasta', 'guaste', 'fuori servizio', 'non funzionanti', 'inattive', 'inactive', 'out of service', 'broken', 'not working'] }, // i18n-ok: parole che l'utente può scrivere nel Chat bot
    ] },
    { tipo: 'corrente', titolo: 'Corrente', voci: [
      { chiave: 'AC', nome: 'Corrente alternata (AC, lenta)', sinonimi: ['ac', 'lenta', 'lente', 'alternata', 'alternating', 'slow'] }, // i18n-ok: parole che l'utente può scrivere nel Chat bot
      { chiave: 'DC', nome: 'Corrente continua (DC, veloce)', sinonimi: ['dc', 'veloce', 'veloci', 'rapida', 'rapide', 'continua', 'fast', 'direct current', 'rapid'] }, // i18n-ok: parole che l'utente può scrivere nel Chat bot
    ] },
  ],
  accese: () => new Set(Object.entries(accesi).flatMap(([tipo, insieme]) => [...insieme].map(k => `${tipo}:${k}`))),
  solo: soloFiltro,
  tutte: tuttiFiltri,
});

function pannelloFiltri(gruppo, tipo, titolo, voci) {
  const blocco = el('div', 'colonnine-filtri');
  blocco.append(el('h3', null, titolo));
  for (const [chiave, nome] of voci) {
    const label = el('label', 'sotto-voce');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = true;
    cb.disabled = true; // si abilita con lo strato acceso
    cb.dataset.filtro = `${tipo}:${chiave}`;
    cb.addEventListener('change', () => impostaFiltro(tipo, chiave, cb.checked, 'pannello'));
    label.append(cb, occhio(), ' ', tl(nome));
    blocco.append(label);
    caselle.set(`${tipo}:${chiave}`, { ...caselle.get(`${tipo}:${chiave}`), pannello: cb });
  }
  gruppo.append(blocco);
}

function creaLegenda() {
  legenda = el('div', 'legenda legenda-monumenti lg-colonnine');
  legenda.hidden = true;
  legenda.append(el('strong', null, 'Colonnine di ricarica'));
  const pallino = col => simboloBadge(ICONA, col);
  const riga = (tipo, chiave, nome, col) => {
    const r = voceFiltro(pallino(col), nome, acceso => impostaFiltro(tipo, chiave, acceso, 'legenda'));
    caselle.set(`${tipo}:${chiave}`, { ...caselle.get(`${tipo}:${chiave}`), legenda: r._filtro.casella });
    return r;
  };
  for (const [nome, col] of STATI) legenda.append(riga('stato', nome, nome, col));
  const tipi = el('div');
  for (const [sigla, nome] of CORRENTI) tipi.append(riga('corrente', sigla, nome, '#fff'));
  legenda.append(tipi);
  legenda.append(el('p', 'uffici-nota', 'Stato dal vivo dalla Piattaforma Unica Nazionale (GSE)'));
  document.getElementById('legende').append(legenda);
}

// Sotto la voce dello strato: i filtri per stato e per tipo di corrente, attivi solo con lo strato acceso.
function creaPannello(gruppo) {
  creaLegenda();
  pannelloFiltri(gruppo, 'stato', 'Stato', STATI.map(([s]) => [s, s]));
  pannelloFiltri(gruppo, 'corrente', 'Corrente', CORRENTI);
}

// Stato aggiornato dallo snapshot remoto: errori di rete non toccano il ripiego del file.
async function aggiornaDalVivo() {
  try {
    const r = applicaSnapshot(dettagli, await scaricaSnapshot());
    if (!r) return;
    aggiornato = r.aggiornato || aggiornato;
    mappa?.getSource(SRC)?.setData(dati());
  } catch (e) {
    console.warn('Colonnine: stato dal vivo non disponibile, uso il file del repository.', e); // i18n-ok: messaggio solo per la console
  }
}

export default {
  id: 'colonnine',
  titolo: 'Servizi',
  sezioniFisse: true, // «Servizi su strada», «Uffici comunali» e «Scuole» restano sezioni a sé: il riordino non attraversa le intestazioni
  argomento: { titolo: 'Servizi su strada', descrizione: 'Colonnine di ricarica per veicoli elettrici di Palermo, con stato dal vivo, potenza e operatore.' },
  aggiungiSorgenti(map) {
    map.addSource(SRC, { type: 'geojson', data: urlDati('colonnine/colonnine.geojson') });
  },
  aggiungiLayer(map) {
    mappa = map;
    registraBadge(map, ICONA, [...STATI.map(([, c]) => c), ALTRO]);
    map.addLayer(layerBadge({ id: PUNTI, source: SRC, immagine: espressioneBadge(ICONA, 'stato', STATI, ALTRO), layout: { visibility: 'none' } }));
    // punti trasparenti sempre presenti: la scheda del luogo mostra le colonnine vicine anche a strato spento
    map.addLayer({ id: HIT, type: 'circle', source: SRC, paint: { 'circle-radius': 10, 'circle-opacity': 0 } });
    let popup = null;
    map.on('click', e => {
      if (map.getLayoutProperty(PUNTI, 'visibility') !== 'visible') return;
      const f = map.queryRenderedFeatures(e.point, { layers: [PUNTI] })[0];
      if (!f) { popup?.remove(); return; }
      const p = completo(f.properties);
      popup = apriPopupScheda(map, { precedente: popup, sezione: 'Colonnine di ricarica', icona: 'colonnine', colore: STATI.find(([s]) => s === p.stato)?.[1] ?? ALTRO, modello: modelloPopupColonnina(p), punto: e.point, lngLat: f.geometry.coordinates });
    });
    registraTooltipStrati(map, [{ layers: [PUNTI], icona: 'colonnine', sezione: 'Colonnine di ricarica', colore: p => STATI.find(([s]) => s === completo(p).stato)?.[1] ?? ALTRO, campione: p => { const col = STATI.find(([s]) => s === completo(p).stato)?.[1]; return col ? campioneTooltip('legenda-monumenti', ['monumenti-pallino', stileBadge(ICONA, col)]) : null; }, modello: p => modelloPopupColonnina(completo(p)) }]);
    map.on('mouseenter', PUNTI, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', PUNTI, () => { map.getCanvas().style.cursor = ''; });
    document.addEventListener(EVENTO, applicaFiltri);
  },
  async avvia() {
    const fc = await (await fetch(urlDati('colonnine/colonnine.geojson'))).json(); // già in cache: è il file della sorgente
    aggiornato = fc.aggiornato ?? '';
    for (const f of fc.features) {
      dettagli.set(f.properties.id, { ...f.properties });
      geometrie.set(f.properties.id, f.geometry);
    }
    aggiornaDalVivo(); // senza attendere: la mappa parte subito con il file
  },
  scheda: {
    vicini: { max: 5 }, // anche i punti nei dintorni del clic (raggio: regolabile dalla legenda, core/raggio-vicini.js) (vedi docs/NUOVO_LAYER.md)
    layers: [HIT],
    // con lo strato acceso, cliccare una colonnina apre subito il suo tab della scheda
    tabAlClic: map => (map.getLayoutProperty(PUNTI, 'visibility') === 'visible' ? 'servizi' : null),
    voci(trovati) { // tutte le colonnine sotto il clic in una sola sezione
      const viste = new Map();
      for (const f of trovati) { const p = completo(f.properties); viste.set(p.id, p); }
      return vociColonnine([...viste.values()], aggiornato, () => graficiColonnine([...dettagli.values()]));
    },
  },
  legendaPannello: '.lg-colonnine', // legenda sotto lo strato nel pannello (core/legenda-pannello.js)
  strati: [{
    id: 'colonnine', etichetta: 'Colonnine di ricarica', sottosezione: 'Colonnine di ricarica', layers: [PUNTI], attivo: false,
    sottovoci: [
      { titolo: 'Stato', voci: STATI.map(([s]) => ({ id: `stato:${s}`, etichetta: s })) },
      { titolo: 'Corrente', voci: CORRENTI.map(([c, nome]) => ({ id: `corrente:${c}`, etichetta: nome })) },
    ],
    suCambio(attivo) {
      if (legenda) legenda.hidden = !attivo;
      for (const { pannello } of caselle.values()) pannello.disabled = !attivo;
    },
  }],
  pannello: creaPannello,
};
