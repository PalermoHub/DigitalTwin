// Pagina «Che cosa sappiamo di un edificio» (mappa-edificio.html).
// Carica la testata del sito e poi il fascicolo-flusso: nessuna mappa, nessun backend.
import { caricaDizionari, applicaDom } from './core/i18n.js';
import { avviaTestata } from './core/testata-pagina.js';
import { avviaFlussi } from './flussi/mappa.js';

await caricaDizionari();
applicaDom(document);
await avviaTestata();
avviaFlussi();
