// Le schede fisse degli strati della pila, a sinistra e a destra, ognuna con una linea fino al bordo del suo disco.
// HTML e SVG sopra la tela: stile dei tooltip della mappa. Dove stanno lo decide `disponiEtichette`.
import { disponiEtichette } from './modello.js';
import { testata } from './tooltip.js';

const W = 190, H = 62; // come in css/spaccato.css
const SVG = 'http://www.w3.org/2000/svg';
const nodo = (tag, className) => Object.assign(document.createElement(tag), { className });

// `nomeDi(id)` → { testo, sotto, cliccabile, attivo, marchio } o null; `suCornice(margini)` → false se le schede non ci stanno
export function creaEtichette(contenitore, { nomeDi, suClic, suCornice }) {
  const radice = nodo('div', 'sp-etichette'); // i18n-ok: classe CSS
  const linee = document.createElementNS(SVG, 'svg');
  radice.append(linee);
  radice.hidden = true;
  contenitore.append(radice);
  const schede = new Map(); // id → { bottone, filo, punto, chiave }
  const legenda = document.getElementById('legende-box'), comandi = document.querySelector('.sp-comandi');
  let accese = false, ancore = [];

  function scheda(id) {
    let s = schede.get(id);
    if (s) return s;
    const bottone = nodo('button', 'sp-etichetta'); // i18n-ok: classe CSS
    bottone.type = 'button';
    bottone.addEventListener('click', () => suClic(id));
    // la rotella sopra una scheda avvicina, come sulla tela
    bottone.addEventListener('wheel', ev => { ev.preventDefault(); contenitore.querySelector('canvas')?.dispatchEvent(new WheelEvent('wheel', ev)); }, { passive: false });
    const filo = document.createElementNS(SVG, 'line'), punto = document.createElementNS(SVG, 'circle');
    punto.setAttribute('r', '3');
    radice.append(bottone);
    linee.append(filo, punto);
    schede.set(id, s = { bottone, filo, punto });
    return s;
  }
  const togli = id => {
    const s = schede.get(id);
    for (const n of [s.bottone, s.filo, s.punto]) n.remove();
    schede.delete(id);
  };
  function disegna() {
    radice.hidden = !accese;
    // sul telefono il CSS le nasconde: la pila resta com'è, anche se l'interruttore era acceso
    if (!accese || !radice.offsetParent) return suCornice(null);
    const qui = contenitore.getBoundingClientRect(), l = legenda?.getBoundingClientRect(), c = comandi?.getBoundingClientRect();
    const sinistra = l?.width ? Math.max(8, l.right - qui.left + 8) : 8, destra = 8;
    if (!suCornice({ sinistra, destra, w: W })) return void (radice.hidden = true); // non ci stanno
    const posti = disponiEtichette(ancore, {
      largo: qui.width, alto: qui.height, w: W, h: H, distacco: 8, sinistra, destra,
      sopra: 64, sotto: c?.height ? Math.max(8, qui.bottom - c.top + 8) : 8,
    });
    const usati = new Set();
    for (const { id, x, y, da, a } of posti) {
      const chi = nomeDi(id);
      if (!chi) continue;
      usati.add(id);
      const s = scheda(id), chiave = `${chi.testo}\n${chi.sotto}`;
      if (s.chiave !== chiave) { // il marchio non cambia finché lo strato è quello
        const sotto = Object.assign(nodo('span', 'sp-etichetta-sotto'), { textContent: chi.sotto }); // i18n-ok: classe CSS
        s.bottone.replaceChildren(testata(chi.testo, chi.marchio), sotto);
        s.bottone.title = chi.testo;
        s.chiave = chiave;
      }
      s.bottone.style.transform = `translate(${x}px, ${y}px)`;
      s.bottone.disabled = !chi.cliccabile;
      s.bottone.setAttribute('aria-pressed', String(!!chi.attivo));
      for (const [k, v] of Object.entries({ x1: da[0], y1: da[1], x2: a[0], y2: a[1] })) s.filo.setAttribute(k, v);
      s.punto.setAttribute('cx', a[0]);
      s.punto.setAttribute('cy', a[1]);
    }
    for (const id of [...schede.keys()]) if (!usati.has(id)) togli(id);
  }
  // «Riduci» e le legende che vanno e vengono spostano il margine sinistro senza ridisegnare la pila
  if (legenda) new ResizeObserver(disegna).observe(legenda);

  return {
    accendi(si) { accese = si; disegna(); },
    aggiorna(nuove) { ancore = nuove; disegna(); },
    svuota() { ancore = []; for (const id of [...schede.keys()]) togli(id); },
  };
}
