// Legende della pila, nel riquadro sulla mappa come nella mappa principale. Sono copie: gli originali restano ai moduli e al
// pannello «Layer», che li ricolloca a ogni cambio (core/legenda-pannello.js).
import { raccogliLegende } from '../core/legenda-pannello.js';
import { iconaInfo } from '../core/info-grafico.js';
import { selettoriLegenda } from './modello.js';

// La copia non comanda nulla e non deve farsi riconoscere come legenda da spostare.
function copia(nodo) {
  const c = nodo.cloneNode(true);
  for (const e of [c, ...c.querySelectorAll('*')]) {
    for (const a of ['id', 'name', 'data-legenda-strato', 'data-legenda-tema']) e.removeAttribute(a);
  }
  // la «i» dei grafici si ricrea (la copia perde gli ascoltatori); gli altri comandi qui non fanno nulla
  c.querySelectorAll('.info-grafico').forEach(b => b.replaceWith(iconaInfo(b.dataset.info)));
  c.querySelectorAll('button:not(.info-grafico), .rosa-interruttore').forEach(b => b.remove());
  // caselle, cursori e menu com'erano in quel momento: la clonazione non porta sempre lo stato corrente
  const campi = nodo.querySelectorAll('input');
  c.querySelectorAll('input').forEach((e, i) => { e.checked = campi[i].checked; e.value = campi[i].value; });
  c.querySelectorAll('input, select').forEach(e => { e.disabled = true; });
  const scelte = nodo.querySelectorAll('select');
  c.querySelectorAll('select').forEach((s, i) => { s.selectedIndex = scelte[i].selectedIndex; });
  // i grafici su canvas si copiano vuoti: va ridisegnata l'immagine
  const tele = nodo.querySelectorAll('canvas');
  c.querySelectorAll('canvas').forEach((tela, i) => { if (tele[i].width && tele[i].height) tela.getContext('2d').drawImage(tele[i], 0, 0); });
  // le parti di una legenda a blocco unico hanno bisogno delle classi d'origine per i loro stili
  if (c.classList.contains('legenda')) return c;
  const classi = [...(nodo.closest('.legenda')?.classList ?? ['legenda'])].filter(n => n !== 'legenda-vuota' && !n.startsWith('lg-'));
  const guscio = Object.assign(document.createElement('div'), { className: classi.join(' ') });
  guscio.append(c);
  return guscio;
}

// Restituisce la funzione che dà le legende di un piano (o null). Va creata a ogni rifacimento dell'elenco:
// una legenda condivisa da più strati compare una volta sola.
export function creaLegendePila(moduli) {
  const legende = raccogliLegende(moduli);
  const usate = new Set();
  return ids => {
    const nodi = selettoriLegenda(ids, legende).flatMap(s => [...document.querySelectorAll(s)])
      .filter(n => !usate.has(n) && !n.hidden && !n.classList.contains('legenda-sostituita') && !n.closest('#sp-legende') && n.childElementCount);
    if (!nodi.length) return null;
    for (const n of nodi) usate.add(n);
    const d = Object.assign(document.createElement('div'), { className: 'sp-legenda-piano' });
    d.append(...nodi.map(copia));
    return d;
  };
}
