// I moduli dei layer traducono le etichette al caricamento: prima i dizionari, poi la pagina.
import { caricaDizionari, applicaDom, creaInterruttoreLingua } from './core/i18n.js';
import { avviaImpostazioni } from './core/impostazioni-mobile.js';

await caricaDizionari();
applicaDom(document);
document.getElementById('switch-tema').after(creaInterruttoreLingua(document));
avviaImpostazioni(); // telefono: tema, lingua e condividi dietro l'ingranaggio
await import('./spaccato-pagina.js');
