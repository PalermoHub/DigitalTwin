import { ordineLinea } from './trasporto-orari.js';
import { stratoLinea } from './trasporto-strati.js';
import { t } from '../core/i18n.js';
import { EVENTO, combina, condizione } from '../core/filtro-zona-punti.js';

// Filtro «Linea» del pannello Filtri: restringe tracciati e fermate a una sola linea. La logica dei filtri MapLibre è pura
// (testabile); `collegaFiltroLinea` la lega al menu e al chip. I filtri di base sono quelli messi da trasporto.js.
const BASE = {
  'trasporto-bus': ['==', ['get', 'tipo'], 'bus'],
  'trasporto-tram': ['==', ['get', 'tipo'], 'tram'],
  'trasporto-fermate': null,
  'trasporto-hit-linee': null,
  'trasporto-hit-fermate': null,
  'trasporto-metro': null,
  'trasporto-metro-tratti': null,
  'trasporto-stazioni': null,
  'trasporto-stazioni-punti': null,
  'trasporto-hit-metro': null,
  'trasporto-hit-stazioni': null,
};
const ORDINE_TIPI = { bus: 0, tram: 1, ferrovia: 2 };

// Una voce per linea (le due direzioni unite): bus, poi tram, poi ferrovia; numeri in ordine numerico.
export function opzioniLinee(linee) {
  const perRotta = new Map();
  for (const x of linee) if (!perRotta.has(x.route_id)) perRotta.set(x.route_id, { route_id: x.route_id, numero: x.numero, nome: x.nome, tipo: x.tipo });
  return [...perRotta.values()].sort((a, b) => (ORDINE_TIPI[a.tipo] ?? 0) - (ORDINE_TIPI[b.tipo] ?? 0) || ordineLinea(a.numero, b.numero));
}

// Filtri per layer: con `linea` solo quella linea e le fermate dove passa; senza, i filtri di base.
export function filtriPerLinea(linea) {
  if (!linea) return { ...BASE };
  const rotta = ['==', ['get', 'route_id'], linea.route_id];
  const fermate = ['in', linea.numero, ['get', 'linee']];
  return {
    'trasporto-bus': ['all', BASE['trasporto-bus'], rotta],
    'trasporto-tram': ['all', BASE['trasporto-tram'], rotta],
    'trasporto-fermate': fermate,
    'trasporto-hit-linee': rotta,
    'trasporto-hit-fermate': fermate,
    'trasporto-metro': rotta,
    'trasporto-metro-tratti': rotta,
    'trasporto-stazioni': fermate,
    'trasporto-stazioni-punti': fermate,
    'trasporto-hit-metro': rotta,
    'trasporto-hit-stazioni': fermate,
  };
}

export const stratiDaAccendere = linea => (linea.tipo === 'ferrovia' ? ['trasporto-metro', 'trasporto-stazioni'] : [stratoLinea(linea.tipo), 'trasporto-fermate']);

// `limiti(route_id)` dà [[o, s], [e, n]] del tracciato. Il chip sta in un contenitore proprio: quello delle zone si riscrive a ogni scelta.
export function collegaFiltroLinea(map, { select, chips, linee, limiti }) {
  const opzioni = opzioniLinee(linee);
  const gruppo = tipo => {
    const g = document.createElement('optgroup');
    g.label = tipo === 'tram' ? 'Tram' : tipo === 'ferrovia' ? 'Metro' : 'Bus';
    for (const o of opzioni.filter(x => x.tipo === tipo)) g.append(new Option(`${o.numero} — ${o.nome}`, o.route_id));
    return g;
  };
  select.replaceChildren(new Option(t('filtro.tutte'), ''), ...['bus', 'tram', 'ferrovia'].map(gruppo).filter(g => g.children.length));

  // Il filtro di zona si somma al filtro Linea (o ai filtri di base) di ogni strato.
  const zonaDi = {
    'trasporto-bus': 'trasporto-linee', 'trasporto-tram': 'trasporto-linee', 'trasporto-hit-linee': 'trasporto-linee',
    'trasporto-fermate': 'trasporto-fermate', 'trasporto-hit-fermate': 'trasporto-fermate',
    'trasporto-metro': 'trasporto-ferrovia-linee', 'trasporto-metro-tratti': 'trasporto-ferrovia-linee', 'trasporto-hit-metro': 'trasporto-ferrovia-linee',
    'trasporto-stazioni': 'trasporto-stazioni', 'trasporto-stazioni-punti': 'trasporto-stazioni', 'trasporto-hit-stazioni': 'trasporto-stazioni',
  };
  let lineaCorrente = null;
  function applica(linea) {
    lineaCorrente = linea;
    for (const [id, filtro] of Object.entries(filtriPerLinea(linea))) {
      if (map.getLayer(id)) map.setFilter(id, combina(filtro, zonaDi[id] ? condizione(zonaDi[id]) : null));
    }
  }

  function scegli(routeId, zoom = true) {
    const linea = opzioni.find(o => o.route_id === routeId) ?? null;
    select.value = linea ? routeId : '';
    applica(linea);
    if (linea) {
      for (const id of stratiDaAccendere(linea)) { // gli strati spenti si accendono, come dalla ricerca
        const casella = document.getElementById(`strato-${id}`);
        if (casella && !casella.checked && !casella.disabled) { casella.checked = true; casella.dispatchEvent(new Event('change')); }
      }
      if (zoom && limiti(routeId)) map.fitBounds(limiti(routeId), { padding: 60, maxZoom: 16 });
    }
    chips.hidden = !linea;
    chips.replaceChildren(...(linea ? [chip(linea)] : []));
  }

  function chip(linea) {
    const c = document.createElement('span');
    c.className = 'chip-zona';
    c.append(`Linea ${linea.numero}: ${linea.nome} `);
    const x = document.createElement('button');
    x.type = 'button';
    x.textContent = '✕';
    x.setAttribute('aria-label', t('trasporto.rimuoviFiltro'));
    x.addEventListener('click', () => scegli('', false));
    c.append(x);
    return c;
  }

  select.addEventListener('change', () => scegli(select.value));
  document.addEventListener(EVENTO, () => applica(lineaCorrente));
  applica(null);
  return { scegli };
}
