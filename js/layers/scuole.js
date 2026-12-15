import { urlDati } from '../core/config.js';
import { registraTooltipStrati, campioneTooltip } from '../core/tooltip.js';
import { filtroInsieme, voceFiltro, voceStrato } from '../core/legenda.js';
import { apriPopupScheda } from './popup-traffico.js';
import { voceScuola, voceSeggio, voceIndirizzo, modelloPopupScuola } from './scheda-scuole.js';
import { voceUsoEdificio } from './scheda-uso.js';
import { coloraEdifici3d, coloriPerFid, senzaVolume, volumi3dAcceso } from '../core/colori-3d.js';
import { tl } from '../core/i18n.js';
import { idBadge, registraBadge, layerBadge, espressioneBadge, stileBadge, simboloBadge } from '../core/icone-mappa.js';
import { EVENTO, combina, condizione, idAmmessi } from '../core/filtro-zona-punti.js';

// Due strati con la stessa struttura: punto della sede + poligono dell'edificio abbinato in dati/scuole/.
// I colori sono propri del viewer (palette.js è una copia vincolata e non si tocca).
const TIPI_SCUOLA = [['Asilo nido', '#f08c00'], ['Plesso scolastico', '#1971c2'], ["Sede dell'istituto", '#2b8a3e']];
const SEGGI_COLORE = '#0c8599';
// In mappa ogni punto ha l'icona del tema (scuola, seggio) nel colore del tipo (vedi core/icone-mappa.js).
const ICONA_SCUOLE = 'scuola';
const ICONA_SEGGI = 'voto';
const ALTRO = '#555';
const iconaDi = k => (k === 'seggi' ? ICONA_SEGGI : ICONA_SCUOLE);
const immagineDi = k => (k === 'seggi' ? idBadge(ICONA_SEGGI, SEGGI_COLORE) : espressioneBadge(ICONA_SCUOLE, 'tipo', TIPI_SCUOLA, ALTRO));

const STRATI = [
  { chiave: 'scuole', etichetta: 'Scuole e asili comunali', titolo: 'Scuole e asili',
    colore: ['match', ['get', 'tipo'], ...TIPI_SCUOLA.flat(), '#555'] },
  { chiave: 'seggi', etichetta: 'Sezioni elettorali (sedi)', titolo: 'Sezioni elettorali',
    colore: SEGGI_COLORE },
];
const ids = k => ({
  punti: `${k}-punti`, poli: `${k}-poli`, contorni: `${k}-contorni`, hitPoli: `${k}-hit-poli`, hitPunti: `${k}-hit-punti`,
});
const visibili = k => [ids(k).poli, ids(k).contorni, ids(k).punti];

const fidPerBene = { scuole: {}, seggi: {} }; // id -> fid degli edifici (stesso id del tile edificato), da <strato>_fid.json
const accesi = { scuole: false, seggi: false }; // strato acceso
let tipiAccesi = new Set(TIPI_SCUOLA.map(([nome]) => nome));

// Filtri dei poligoni e colore dei volumi 3D: con edifici-3d acceso l'edificio col fid si colora nel volume e il poligono piatto sparisce.
function aggiorna3d(map, s) {
  const i = ids(s.chiave);
  const tipo = s.chiave === 'scuole';
  const filtro = combina(tipo ? filtroInsieme(['get', 'tipo'], tipiAccesi, TIPI_SCUOLA.length) : null, tipo ? condizione('scuole') : null);
  const volume = volumi3dAcceso(map);
  for (const id of [i.poli, i.contorni]) map.setFilter(id, volume ? senzaVolume(filtro) : filtro);
  for (const id of [i.punti, i.hitPoli, i.hitPunti]) map.setFilter(id, filtro);
  const idsZona = tipo ? idAmmessi('scuole') : null;
  const fid = tipo && idsZona
    ? Object.fromEntries(Object.entries(fidPerBene.scuole).filter(([id]) => idsZona.has(String(id))))
    : fidPerBene[tipo ? 'scuole' : 'seggi'];
  const colori = tipo
    ? coloriPerFid(fid, id => dettagli.get(id)?.tipo, Object.fromEntries(TIPI_SCUOLA), [...tipiAccesi])
    : coloriPerFid(fid, () => 'seggi', { seggi: SEGGI_COLORE }, ['seggi']);
  coloraEdifici3d(map, s.chiave, accesi[s.chiave] ? colori : null);
}

const dettagli = new Map(); // id -> proprietà complete (stanno solo sul punto; i poligoni portano id, nome e tipo)
const completo = p => dettagli.get(p.id) ?? p;
let legenda = null;

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = tl(testo);
  return e;
}

function collegaPopup(map, s) {
  const { punti, poli } = ids(s.chiave);
  registraTooltipStrati(map, [{ layers: [punti, poli], icona: 'scuola', sezione: 'Scuole e sezioni elettorali', colore: p => (s.chiave === 'seggi' ? SEGGI_COLORE : TIPI_SCUOLA.find(([n]) => n === p.tipo)?.[1]) ?? '#495057', campione: p => { const col = s.chiave === 'seggi' ? SEGGI_COLORE : TIPI_SCUOLA.find(([n]) => n === p.tipo)?.[1]; return col ? campioneTooltip('legenda-monumenti', ['monumenti-pallino', stileBadge(iconaDi(s.chiave), col)]) : null; }, modello: p => modelloPopupScuola(completo(p)) }]);
  let popup = null;
  map.on('click', e => {
    if (map.getLayoutProperty(poli, 'visibility') !== 'visible') return;
    const f = map.queryRenderedFeatures(e.point, { layers: [punti, poli] })[0];
    if (!f) { popup?.remove(); return; }
    const p = completo(f.properties);
    const colore = s.chiave === 'seggi' ? SEGGI_COLORE : TIPI_SCUOLA.find(([n]) => n === p.tipo)?.[1] ?? SEGGI_COLORE;
    popup = apriPopupScheda(map, { precedente: popup, sezione: s.chiave === 'seggi' ? 'Sedi elettorali' : 'Scuole e asili', icona: iconaDi(s.chiave), colore, modello: modelloPopupScuola(p), punto: e.point, lngLat: e.lngLat });
  });
  for (const id of [punti, poli]) {
    map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
  }
}

// Legenda in #legende: una voce per strato, visibile solo a strato acceso. Ogni voce è un filtro: i tipi di scuola
// restringono punti, edifici e dati della scheda; la sede delle sezioni elettorali accende e spegne lo strato.
function creaLegenda(_gruppo, map) {
  legenda = {};
  for (const s of STRATI) {
    const box = el('div', `legenda legenda-monumenti lg-${s.chiave}`);
    box.hidden = true;
    box.append(el('strong', null, s.titolo));
    if (s.chiave === 'scuole') {
      for (const [nome, col] of TIPI_SCUOLA) {
        box.append(voceFiltro(simboloBadge(ICONA_SCUOLE, col), nome, acceso => {
          acceso ? tipiAccesi.add(nome) : tipiAccesi.delete(nome);
          aggiorna3d(map, s);
        }));
      }
    } else {
      box.append(voceStrato(simboloBadge(ICONA_SEGGI, SEGGI_COLORE), 'Sede di sezioni elettorali', s.chiave));
    }
    legenda[s.chiave] = box;
    document.getElementById('legende').append(box);
  }
}

export default {
  id: 'scuole',
  titolo: 'Scuole e sezioni elettorali',
  argomento: { titolo: 'Scuole e sezioni elettorali', descrizione: 'Scuole e asili comunali e sedi delle sezioni elettorali.' },
  gruppo: 'colonnine', // dentro «Servizi su strada»
  sezione: 'Scuole e sezioni elettorali',
  sezioniFisse: true, // il titolo non viaggia con lo strato nel riordino
  aggiungiSorgenti(map) {
    for (const { chiave } of STRATI) {
      map.addSource(chiave, { type: 'geojson', data: urlDati(`scuole/${chiave}.geojson`) });
      map.addSource(`${chiave}-edifici`, { type: 'geojson', data: urlDati(`scuole/${chiave}_edifici.geojson`) });
    }
  },
  aggiungiLayer(map) {
    registraBadge(map, ICONA_SCUOLE, [...TIPI_SCUOLA.map(([, c]) => c), ALTRO]);
    registraBadge(map, ICONA_SEGGI, [SEGGI_COLORE]);
    const nascosto = { visibility: 'none' };
    for (const s of STRATI) {
      const i = ids(s.chiave);
      const edifici = `${s.chiave}-edifici`;
      map.addLayer({ id: i.poli, type: 'fill', source: edifici, layout: nascosto, paint: { 'fill-color': s.colore, 'fill-opacity': 0.85 } });
      map.addLayer({ id: i.contorni, type: 'line', source: edifici, layout: nascosto, paint: { 'line-color': '#222', 'line-width': 1 } });
      map.addLayer(layerBadge({ id: i.punti, source: s.chiave, immagine: immagineDi(s.chiave), layout: nascosto }));
      // poligoni e punti trasparenti, sempre presenti: la scheda mostra i dati anche a strato spento
      map.addLayer({ id: i.hitPoli, type: 'fill', source: edifici, paint: { 'fill-opacity': 0 } });
      map.addLayer({ id: i.hitPunti, type: 'circle', source: s.chiave, paint: { 'circle-radius': 9, 'circle-opacity': 0 } });
      collegaPopup(map, s);
    }
    document.addEventListener(EVENTO, () => STRATI.forEach(s => aggiorna3d(map, s)));
  },
  async avvia(map) {
    await Promise.all(STRATI.map(async s => {
      const dati = await (await fetch(urlDati(`scuole/${s.chiave}.geojson`))).json(); // già in cache: è il file della sorgente
      for (const f of dati.features) dettagli.set(f.properties.id, f.properties);
      try {
        fidPerBene[s.chiave] = await (await fetch(urlDati(`scuole/${s.chiave}_fid.json`))).json();
      } catch { fidPerBene[s.chiave] = {}; } // senza il file gli edifici restano poligoni piatti
    }));
    document.addEventListener('vista3d', () => STRATI.forEach(s => aggiorna3d(map, s))); // i volumi 3D si accendono e spengono
    STRATI.forEach(s => aggiorna3d(map, s));
  },
  strati: STRATI.map(s => ({
    id: s.chiave, legendaPannello: `.lg-${s.chiave}`, etichetta: s.etichetta, layers: visibili(s.chiave), attivo: false,
    suCambio(attivo, map) {
      accesi[s.chiave] = attivo;
      aggiorna3d(map, s);
      if (legenda) legenda[s.chiave].hidden = !attivo;
    },
  })),
  pannello: creaLegenda,
  scheda: {
    vicini: { max: 5 }, // anche i punti nei dintorni del clic (raggio: regolabile dalla legenda, core/raggio-vicini.js) (vedi docs/NUOVO_LAYER.md)
    layers: STRATI.flatMap(s => [ids(s.chiave).hitPoli, ids(s.chiave).hitPunti]),
    voci(trovati) {
      const visti = new Set();
      return trovati.flatMap(f => {
        const p = completo(f.properties);
        if (visti.has(p.id)) return [];
        visti.add(p.id);
        const seggio = p.id.startsWith('seggio');
        const voci = seggio ? [voceSeggio(p), voceIndirizzo(p, 2)] : [voceScuola(p), voceIndirizzo(p, 1)];
        // clic sul poligono: l'edificio è una scuola o una sede di seggio (migliora l'uso UNK dell'edificato)
        if (f.layer.id.endsWith('-hit-poli')) voci.push(voceUsoEdificio(seggio ? 'seggio' : 'scuola'));
        return voci;
      });
    },
  },
};
