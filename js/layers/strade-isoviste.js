import { urlDati } from '../core/config.js';
import { creaIsoviste } from './strade/isoviste/mappa.js';
import { creaVista } from './strade/isoviste/vista.js';

// «Isoviste»: che cosa si vede da ogni punto di una via (raggio 100 m, tra le facciate degli edifici) e che voto ne esce.
// Il calcolo gira in un Web Worker (strade/isoviste/worker.js) sui tile degli edifici e di Walkably, scaricati solo attorno alla via.
// La via si sceglie toccandola con lo strato acceso; il punto nero si trascina lungo la via (e su un'altra via, se lo si porta sopra).
let iso = null, legenda = null, acceso = false, vista = null;

// la sezione «Vista» (voto, bussola, frasi) sta nella scheda della via, sotto il profilo; si vede solo con lo strato acceso
export const vistaDom = () => vista?.radice ?? document.createElement('div');

// durante il trascinamento del punto la scheda non deve aprirsi al rilascio
export const clicRiservato = () => acceso && !!iso?.trascina;

const assoluto = rel => new URL(urlDati(rel), location.href).href;

// `forn`: { hit: id dello strato cliccabile delle vie, via(id) → {id, nome, parti, pezzi, profilo}, sotto({x, y}) → [{id, parti}] }
export function aggiungiLayerIsoviste(map, forn) {
  legenda = document.createElement('div');
  legenda.className = 'legenda lg-sg lg-strade-isv'; legenda.hidden = true;
  const urls = {
    edificato: 'https://gbvitrano.github.io/palermo_popolazione/data/edificato.pmtiles',
    walkably: assoluto('camminabilita/camminabilita.pmtiles'),
    luoghi: assoluto('camminabilita/luoghi_osm.json'),
    osm: assoluto('analisi-strade/isoviste_osm.json'),
    segnalati: assoluto('analisi-strade/isoviste_segnalati.json'),
    accessi: assoluto('analisi-strade/isoviste_accessi.json'),
    civici: assoluto('analisi-strade/civici.json'),
    confini: assoluto('analisi-strade/comune.geojson'),
  };
  vista = creaVista({ onPunto: i => iso?.vai(i) });
  iso = creaIsoviste(map, {
    legenda, urls, sotto: 'isv-linea-bordo', vieSotto: forn.sotto, onStato: st => vista.aggiorna(st),
    onCambiaVia: async id => iso.via(await forn.via(id)),
  });
  map.on('click', forn.hit, async e => {
    if (!acceso || iso.trascina) return;
    const id = e.features?.[0]?.properties?.id;
    if (id) iso.via(await forn.via(id));
  });
}

export function suCambioIsoviste(on) { acceso = on; iso?.imposta(on); }

export function creaLegendaIsoviste() { document.getElementById('legende').append(legenda); }
