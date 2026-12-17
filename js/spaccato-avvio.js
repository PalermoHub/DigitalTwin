// I moduli dei layer traducono le etichette al caricamento: prima i dizionari, poi la pagina.
import { caricaDizionari, applicaDom } from './core/i18n.js';

await caricaDizionari();
applicaDom(document);
await import('./spaccato-pagina.js');
