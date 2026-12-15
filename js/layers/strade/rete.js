import { urlDati } from '../../core/config.js';
import { creaGrafo } from './percorso.js';

// Grafo pedonale/ciclabile di dati/analisi-strade/router_rete.json: lo scaricano «Dove arrivo» e «Percorso», una volta sola.
let lettura = null;
export const caricaRete = () => (lettura ??= fetch(urlDati('analisi-strade/router_rete.json')).then(r => r.json())
  .then(d => ({ grafo: Object.assign(creaGrafo(d), { nomi: d.nomi, nome_arco: d.nome_arco }), semafori: Array.isArray(d.semafori) ? new Set(d.semafori) : null }))
  .catch(e => { lettura = null; throw e; }));
