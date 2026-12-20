import { urlDati, pmt } from '../core/config.js';
import { collegamento } from '../core/url-sicuro.js';
import { registraTooltipStrati, campioneTooltip } from '../core/tooltip.js';
import { occhio } from '../core/pannello.js';
import { voceFiltro } from '../core/legenda.js';
import { voceMonumento, modelloPopup, idScomparsi, filtroEdifici } from './scheda-monumenti.js';
import { coloraEdifici3d, coloriPerFid, volumi3dAcceso } from '../core/colori-3d.js';
import { voceUsoEdificio } from './scheda-uso.js';
import { tl, t } from '../core/i18n.js';
import { registraGlifo, layerGlifo, espressioneGlifo, stileGlifo, simboloGlifo } from '../core/icone-mappa.js';
import { EVENTO, combina, condizione, idAmmessi } from '../core/filtro-zona-punti.js';
import { apriPopupScheda } from './popup-traffico.js';

// Un colore per categoria (poligono dell'edificio e marker). palette.js è una copia vincolata
// di quella di palermo_popolazione e non si tocca: questi colori sono specifici del viewer.
const MONUMENTI_CATEGORIE = [
  ['Chiese ed Oratori', '#8e44ad'],
  ['Monumenti', '#c0392b'],
  ['Teatri', '#d35400'],
  ['Dimore e Ville storiche', '#16a085'],
  ['Palazzi', '#2c6fbb'],
  ["Gallerie d'Arte e Musei", '#b8860b'],
  ['Biblioteche', '#6d4c41'],
  ['Giardini e Spazi verdi', '#2e8b57'],
  ['Mercati storici', '#e67e22'],
  ['Zone Archeologiche', '#7f8c8d'],
  ['Rifugi e memoria bellica', '#34495e'],
  ['Altri luoghi', '#a0a7b4'],
];

const SRC = 'monumenti'; // punti, raggruppati in cluster
const SRC_EDIFICI = 'monumenti-edifici'; // poligoni degli edifici (non si raggruppano)
// In mappa il luogo singolo è la sagoma di un'icona che dipende dalla categoria (vedi core/icone-mappa.js); i gruppi di luoghi restano cerchi.
const ICONE_CATEGORIE = [
  ['Chiese ed Oratori', 'chiesa'], ['Monumenti', 'monumento'], ['Teatri', 'teatro'], ['Dimore e Ville storiche', 'casa'],
  ['Palazzi', 'edifici'], ["Gallerie d'Arte e Musei", 'tavolozza'], ['Biblioteche', 'biblioteca'], ['Giardini e Spazi verdi', 'parco'],
  ['Mercati storici', 'mercato'], ['Zone Archeologiche', 'rovine'], ['Rifugi e memoria bellica', 'vincolo'],
];
const ICONA_ALTRI = 'indirizzo'; // «Altri luoghi» e ogni categoria non prevista
const iconaCategoria = nome => ICONE_CATEGORIE.find(([n]) => n === nome)?.[1] ?? ICONA_ALTRI;
const PUNTI = 'monumenti-punti';
const CLUSTER = 'monumenti-cluster';
const CLUSTER_N = 'monumenti-cluster-n';
const POLI = 'monumenti-poli';
const CONTORNI = 'monumenti-contorni';
const LAYERS = [POLI, CONTORNI, CLUSTER, CLUSTER_N, PUNTI];
const CLUSTER_MAX_ZOOM = 16; // dallo zoom 17 ogni luogo ha il suo punto
const singolo = ['!', ['has', 'point_count']];
let puntiTutti = []; // tutti i punti, per ricalcolare i cluster quando la legenda spegne una categoria
// poligoni e punti trasparenti, sempre presenti: la scheda del luogo mostra il monumento anche a layer spento
const HIT_POLI = 'monumenti-hit-poli';
const HIT_PUNTI = 'monumenti-hit-punti';
let legenda = null;
let scomparsi = []; // id dei beni non più presenti: niente poligono, solo il punto
let fidPerBene = {}; // id del bene -> fid degli edifici (stesso id del tile edificato), da edifici_fid.json
let strato = false; // lo strato è acceso
let categorieAccese = MONUMENTI_CATEGORIE.map(([nome]) => nome);
// Il disegno salta i poligoni dei beni non più presenti (sono edifici di oggi); lo strato dei clic li tiene, così la scheda
// racconta anche cosa sorgeva lì.
const filtraEdifici = map => {
  const volume3d = volumi3dAcceso(map);
  stileCluster(map, volume3d);
  const zona = condizione('monumenti');
  for (const id of [POLI, CONTORNI]) map.setFilter(id, combina(filtroEdifici(categorieAccese, scomparsi, volume3d), zona));
  map.setFilter(HIT_POLI, combina(filtroEdifici(categorieAccese, []), zona));
  // in 3D l'edificio del monumento si colora nel volume di edifici-3d (stesso fid del tile edificato)
  const ids = idAmmessi('monumenti');
  const fidZona = ids ? Object.fromEntries(Object.entries(fidPerBene).filter(([id]) => ids.has(String(id)))) : fidPerBene;
  coloraEdifici3d(map, 'monumenti', strato && Object.keys(fidZona).length
    ? coloriPerFid(fidZona, id => dettagli.get(id)?.categoria, coloriCategorie, categorieAccese, scomparsi) : null);
};
// In 3D i gruppi coprirebbero i tetti: cerchi più piccoli e più trasparenti.
const RAGGI_CLUSTER = [14, 10, 18, 50, 23, 200, 29];
const stileCluster = (map, volume3d) => {
  const r = volume3d ? RAGGI_CLUSTER.map((v, i) => (i % 2 === 0 ? Math.round(v * 0.7) : v)) : RAGGI_CLUSTER;
  map.setPaintProperty(CLUSTER, 'circle-radius', ['step', ['get', 'point_count'], ...r]);
  map.setPaintProperty(CLUSTER, 'circle-opacity', volume3d ? 0.6 : 0.85);
};
// La sorgente dei punti (con i cluster) riceve solo le categorie accese e, se c'è una zona, i punti della zona.
const applicaPunti = map => {
  if (!puntiTutti.length) return;
  const ids = idAmmessi('monumenti');
  const features = puntiTutti.filter(f => categorieAccese.includes(f.properties.categoria) && (!ids || ids.has(String(f.properties.id))));
  map.getSource(SRC)?.setData({ type: 'FeatureCollection', features });
};

// dettagli completi per id (stanno solo sul punto: i poligoni portano id, nome e categoria)
const dettagli = new Map();
const completo = p => dettagli.get(p.id) ?? p;

const risolvi = rel => urlDati(`monumenti/${rel}`);
const coloriCategorie = Object.fromEntries(MONUMENTI_CATEGORIE);
const colore = ['match', ['get', 'categoria'], ...MONUMENTI_CATEGORIE.flat(), '#555'];

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = tl(testo);
  return e;
}

// Corpo del popup unico: foto, breve descrizione e pulsante verso il portale del Comune.
function corpoPopup(m) {
  const nodi = [];
  if (m.foto) {
    const img = el('img', 'monumento-foto');
    img.src = m.foto;
    img.alt = m.titolo;
    img.loading = 'lazy';
    img.addEventListener('error', () => img.remove());
    nodi.push(img);
  }
  if (m.scomparso) nodi.push(el('p', 'monumento-scomparso', t('monumento.scomparso.avviso')));
  if (m.descrizione) nodi.push(el('p', 'monumento-desc', m.descrizione));
  if (m.url) {
    const a = el('a', 'monumento-link', 'Vai al sito del Comune');
    collegamento(a, m.url);
    nodi.push(a);
  } else {
    nodi.push(el('p', 'monumento-fonte', t('layer.fonte', { fonte: tl(m.fonte) })));
  }
  return nodi;
}

function collegaPopup(map) {
  let popup = null;
  registraTooltipStrati(map, [{ layers: [POLI, PUNTI], icona: 'monumento', sezione: 'Monumenti', colore: p => MONUMENTI_CATEGORIE.find(([n]) => n === completo(p).categoria)?.[1] ?? '#555', campione: p => { const col = MONUMENTI_CATEGORIE.find(([n]) => n === completo(p).categoria)?.[1]; return col ? campioneTooltip('legenda-monumenti', ['monumenti-pallino', stileGlifo(iconaCategoria(completo(p).categoria), col)]) : null; }, modello: p => ({ titolo: completo(p).nome, sottotitolo: completo(p).categoria }) }]);
  map.on('click', e => {
    if (map.getLayoutProperty(POLI, 'visibility') !== 'visible') return;
    const f = map.queryRenderedFeatures(e.point, { layers: LAYERS.filter(id => map.getLayer(id)) })[0];
    if (!f) { popup?.remove(); return; }
    if (f.properties.cluster) { // un cluster si apre zoomando fino a separare i luoghi
      map.getSource(SRC).getClusterExpansionZoom(f.properties.cluster_id)
        .then(zoom => map.easeTo({ center: f.geometry.coordinates, zoom: zoom + 0.5 }));
      return;
    }
    const p = completo(f.properties);
    const m = modelloPopup(p, risolvi);
    popup = apriPopupScheda(map, { precedente: popup, sezione: 'Monumenti', icona: 'monumento', colore: MONUMENTI_CATEGORIE.find(([n]) => n === p.categoria)?.[1] ?? '#555', modello: { titolo: m.titolo, sottotitolo: m.categoria }, corpo: corpoPopup(m), punto: e.point, lngLat: e.lngLat });
  });
  for (const id of LAYERS) {
    map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
  }
}

// I beni non più presenti restano sulla mappa come punto più tenue. Gli id vengono dalle descrizioni, quindi lo stile
// si ritocca appena i dati sono caricati.
function attenuaScomparsi(map, ids) {
  if (!ids.length || !map.getLayer(PUNTI)) return;
  const assente = ['in', ['get', 'id'], ['literal', ids]];
  map.setPaintProperty(PUNTI, 'icon-opacity', ['case', assente, 0.4, 1]);
  map.setPaintProperty(PUNTI, 'icon-halo-color', ['case', assente, 'rgba(255,255,255,0.5)', '#fff']);
}

// Caselle delle categorie nel menu del layer e nella legenda: restano allineate (stessa categoria, due caselle).
const caselle = new Map(); // categoria -> { pannello, legenda }

// Legenda delle categorie in #legende: compare solo a layer attivo e ogni voce accende/spegne la categoria.
// Le stesse categorie compaiono come sottovoci nel menu del layer.
function creaLegenda(gruppo, map) {
  const attive = new Set(MONUMENTI_CATEGORIE.map(([nome]) => nome));
  const applica = () => {
    categorieAccese = [...attive];
    filtraEdifici(map);
    // i cluster contano solo i punti di zona e delle categorie accese: si rialimenta la sorgente
    applicaPunti(map);
  };
  const imposta = (nome, acceso, origine) => {
    acceso ? attive.add(nome) : attive.delete(nome);
    for (const [dove, casella] of Object.entries(caselle.get(nome))) if (dove !== origine) casella.checked = acceso;
    applica();
  };
  legenda = el('div', 'legenda legenda-monumenti lg-monumenti');
  legenda.hidden = true;
  legenda.append(el('strong', null, 'Monumenti'));
  const blocco = el('div', 'colonnine-filtri');
  for (const [nome, col] of MONUMENTI_CATEGORIE) {
    const pallino = simboloGlifo(iconaCategoria(nome), col);
    pallino.dataset.temaCat = `monumenti|${nome}`; // il pannellino dei colori lo aggiorna
    const riga = voceFiltro(pallino, nome, acceso => imposta(nome, acceso, 'legenda'));
    legenda.append(riga);
    const label = el('label', 'sotto-voce');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = true;
    cb.disabled = true; // si abilita con lo strato acceso
    cb.dataset.filtro = `categoria:${nome}`;
    cb.addEventListener('change', () => imposta(nome, cb.checked, 'pannello'));
    const p = pallino.cloneNode();
    label.append(cb, occhio(), ' ', p, ' ', nome);
    blocco.append(label);
    caselle.set(nome, { pannello: cb, legenda: riga._filtro.casella });
  }
  const assente = el('div', 'monumenti-cat monumenti-assente');
  assente.append(el('i', 'monumenti-pallino monumenti-pallino--assente'), t('monumento.scomparso.etichetta'));
  legenda.append(assente);
  gruppo.append(blocco);
  document.getElementById('legende').append(legenda);
}

export default {
  id: 'monumenti',
  titolo: 'Monumenti',
  argomento: { titolo: 'Monumenti', descrizione: 'Monumenti e luoghi di interesse storico-culturale, con foto e scheda del Portale del Turismo.' },
  aggiungiSorgenti(map) {
    map.addSource(SRC, {
      type: 'geojson', data: urlDati('monumenti/monumenti.geojson'),
      cluster: true, clusterMaxZoom: CLUSTER_MAX_ZOOM, clusterRadius: 45,
    });
    map.addSource(SRC_EDIFICI, { type: 'vector', url: pmt('monumenti/monumenti_edifici.pmtiles') });
  },
  aggiungiLayer(map) {
    const nascosto = { visibility: 'none' };
    // edificio del monumento colorato sopra l'edificato (solo dove l'abbinamento ha trovato un poligono)
    map.addLayer({ id: POLI, type: 'fill', source: SRC_EDIFICI, 'source-layer': 'edifici', layout: nascosto, paint: { 'fill-color': colore, 'fill-opacity': 0.85 } });
    map.addLayer({ id: CONTORNI, type: 'line', source: SRC_EDIFICI, 'source-layer': 'edifici', layout: nascosto, paint: { 'line-color': '#222', 'line-width': 1 } });
    // gruppi di luoghi vicini: cerchio col numero, più grande dove sono di più
    map.addLayer({
      id: CLUSTER, type: 'circle', source: SRC, filter: ['has', 'point_count'], layout: nascosto,
      paint: {
        'circle-color': '#4a5d8a', 'circle-opacity': 0.85, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2,
        'circle-radius': ['step', ['get', 'point_count'], ...RAGGI_CLUSTER],
      },
    });
    map.addLayer({
      id: CLUSTER_N, type: 'symbol', source: SRC, filter: ['has', 'point_count'],
      layout: {
        visibility: 'none', 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 12,
        'text-allow-overlap': true,
      },
      paint: { 'text-color': '#fff' },
    });
    // luogo singolo: unico segno per giardini/aree archeologiche e riferimento sopra il poligono
    for (const icona of new Set([...ICONE_CATEGORIE.map(([, i]) => i), ICONA_ALTRI])) registraGlifo(map, icona);
    map.addLayer({ ...layerGlifo({ id: PUNTI, source: SRC, immagine: espressioneGlifo('categoria', ICONE_CATEGORIE, ICONA_ALTRI), colore, layout: nascosto }), filter: singolo });
    // poligoni e punti trasparenti, sempre presenti: la scheda mostra il monumento anche a layer spento
    map.addLayer({ id: HIT_POLI, type: 'fill', source: SRC_EDIFICI, 'source-layer': 'edifici', paint: { 'fill-opacity': 0 } });
    map.addLayer({ id: HIT_PUNTI, type: 'circle', source: SRC, filter: singolo, paint: { 'circle-radius': 9, 'circle-opacity': 0 } });
    document.addEventListener(EVENTO, () => { filtraEdifici(map); applicaPunti(map); });
    collegaPopup(map);
  },
  async avvia(map) {
    const dati = await (await fetch(urlDati('monumenti/monumenti.geojson'))).json(); // già in cache: è il file della sorgente
    puntiTutti = dati.features;
    for (const f of puntiTutti) dettagli.set(f.properties.id, f.properties);
    scomparsi = idScomparsi(puntiTutti.map(f => f.properties));
    try {
      fidPerBene = await (await fetch(risolvi('edifici_fid.json'))).json();
    } catch { fidPerBene = {}; } // senza il file i monumenti restano poligoni piatti
    document.addEventListener('vista3d', () => filtraEdifici(map)); // i volumi 3D si accendono e spengono
    filtraEdifici(map);
    if (idAmmessi('monumenti') || categorieAccese.length < MONUMENTI_CATEGORIE.length) applicaPunti(map);
    attenuaScomparsi(map, scomparsi);
  },
  legendaPannello: '.lg-monumenti', // legenda sotto lo strato nel pannello (core/legenda-pannello.js)
  strati: [{ id: 'monumenti', etichetta: 'Monumenti (Portale del Turismo)', layers: LAYERS, attivo: false,
    sottovoci: [{ titolo: 'Categorie', voci: MONUMENTI_CATEGORIE.map(([nome]) => ({ id: `categoria:${nome}`, etichetta: nome })) }],
    suCambio(attivo, map) {
      strato = attivo;
      filtraEdifici(map);
      if (legenda) legenda.hidden = !attivo;
      for (const { pannello } of caselle.values()) pannello.disabled = !attivo;
    },
  }],
  pannello: creaLegenda,
  scheda: {
    vicini: { max: 5 }, // anche i punti nei dintorni del clic (raggio: regolabile dalla legenda, core/raggio-vicini.js) (vedi docs/NUOVO_LAYER.md)
    layers: [HIT_POLI, HIT_PUNTI],
    voci(trovati) {
      const visti = new Set();
      return trovati.flatMap(f => {
        if (visti.has(f.properties.id)) return [];
        visti.add(f.properties.id);
        return [voceMonumento(completo(f.properties), risolvi)];
      }).concat(trovati.some(f => f.layer.id === HIT_POLI) ? [voceUsoEdificio('monumento')] : []); // clic sul poligono: l'edificio è un monumento
    },
  },
};
