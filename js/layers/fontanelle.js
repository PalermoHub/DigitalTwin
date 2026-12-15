import { urlDati } from '../core/config.js';
import { registraTooltipStrati, campioneTooltip } from '../core/tooltip.js';
import { voceStrato } from '../core/legenda.js';
import { voceFontanella, modelloPopupFontanella } from './scheda-fontanelle.js';
import { tl, t } from '../core/i18n.js';
import { apriPopupScheda } from './popup-traffico.js';

import { registraGlifo, layerGlifo, stileGlifo, simboloGlifo } from '../core/icone-mappa.js';
import { EVENTO, condizione } from '../core/filtro-zona-punti.js';

const COLORE = '#1c7ed6';
const SRC = 'fontanelle';
const ICONA = 'fontanella'; // in mappa è la sagoma dell'icona (vedi core/icone-mappa.js)
const PUNTI = 'fontanelle-punti';
const HIT = 'fontanelle-hit-punti'; // punti trasparenti, sempre presenti: la scheda mostra la fontanella anche a strato spento

const dettagli = new Map(); // id -> proprietà complete
const completo = p => dettagli.get(p.id) ?? p;
let legenda = null;

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = tl(testo);
  return e;
}

// Righe nel popup unico; sotto, la fonte dei dati.
const corpoPopup = m => [el('p', 'monumento-fonte', t('layer.fonte', { fonte: tl(m.fonte) }))];

function collegaPopup(map) {
  let popup = null;
  map.on('click', e => {
    if (map.getLayoutProperty(PUNTI, 'visibility') !== 'visible') return;
    const f = map.queryRenderedFeatures(e.point, { layers: [PUNTI] })[0];
    if (!f) { popup?.remove(); return; }
    const modello = modelloPopupFontanella(completo(f.properties));
    popup = apriPopupScheda(map, { precedente: popup, sezione: 'Fontanelle', icona: 'fontanella', colore: COLORE, modello, corpo: corpoPopup(modello), punto: e.point, lngLat: e.lngLat });
  });
  registraTooltipStrati(map, [{ layers: [PUNTI], icona: 'fontanella', sezione: 'Fontanelle', colore: () => COLORE, campione: () => campioneTooltip('legenda-monumenti', ['monumenti-pallino', stileGlifo(ICONA, COLORE)]), modello: p => modelloPopupFontanella(completo(p)) }]);
  map.on('mouseenter', PUNTI, () => { map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', PUNTI, () => { map.getCanvas().style.cursor = ''; });
}

function applicaFiltro(map) {
  const filtro = condizione('fontanelle');
  for (const id of [PUNTI, HIT]) if (map.getLayer(id)) map.setFilter(id, filtro);
}

function creaLegenda() {
  legenda = el('div', 'legenda legenda-monumenti legenda-fontanelle lg-fontanelle');
  legenda.hidden = true;
  legenda.append(el('strong', null, 'Fontanelle'));
  legenda.append(voceStrato(simboloGlifo(ICONA, COLORE), 'Fontanella pubblica', 'fontanelle'));
  document.getElementById('legende').append(legenda);
}

export default {
  id: 'fontanelle',
  titolo: 'Fontanelle',
  argomento: { titolo: 'Fontanelle', descrizione: 'Fontanelle pubbliche di Palermo, con indirizzo e link agli approfondimenti su PalermoHub.' },
  gruppo: 'monumenti', // dentro «Monumenti»
  sezione: 'Fontanelle',
  aggiungiSorgenti(map) {
    map.addSource(SRC, { type: 'geojson', data: urlDati('fontanelle/fontanelle.geojson') });
  },
  aggiungiLayer(map) {
    registraGlifo(map, ICONA);
    map.addLayer(layerGlifo({ id: PUNTI, source: SRC, icona: ICONA, colore: COLORE, layout: { visibility: 'none' } }));
    map.addLayer({ id: HIT, type: 'circle', source: SRC, paint: { 'circle-radius': 9, 'circle-opacity': 0 } });
    applicaFiltro(map);
    document.addEventListener(EVENTO, () => applicaFiltro(map));
    collegaPopup(map);
  },
  async avvia() {
    const dati = await (await fetch(urlDati('fontanelle/fontanelle.geojson'))).json(); // già in cache: è il file della sorgente
    for (const f of dati.features) dettagli.set(f.properties.id, f.properties);
  },
  legendaPannello: '.lg-fontanelle', // legenda sotto lo strato nel pannello (core/legenda-pannello.js)
  strati: [{ id: 'fontanelle', etichetta: 'Fontanelle pubbliche', layers: [PUNTI], attivo: false, legenda: '.legenda-fontanelle',
    suCambio(attivo) { if (legenda) legenda.hidden = !attivo; } }],
  pannello: creaLegenda,
  scheda: {
    vicini: { max: 5 }, // anche i punti nei dintorni del clic (raggio: regolabile dalla legenda, core/raggio-vicini.js) (vedi docs/NUOVO_LAYER.md)
    layers: [HIT],
    voci(trovati) {
      const visti = new Set();
      return trovati.flatMap(f => {
        if (visti.has(f.properties.id)) return [];
        visti.add(f.properties.id);
        return [voceFontanella(completo(f.properties))];
      });
    },
  },
};
