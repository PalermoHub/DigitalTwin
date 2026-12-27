import { CENTRO, ZOOM, ZOOM_SLIDER } from './config.js';
import { t } from './i18n.js';
import { collegaStreetView } from './streetview.js';
import { collegaGeolocalizzazione } from './geolocalizzazione.js';
import { segnala } from './pannello.js';


// Cursore dello zoom con il suo numero, sincronizzato con la mappa (anche in «Palermo a strati»).
export function collegaZoom(map) {
  const slider = document.getElementById('zoom-slider');
  const badge = document.getElementById('zoom-badge');
  const mostra = z => {
    slider.value = z;
    badge.textContent = Number.isInteger(z) ? String(z) : z.toFixed(1);
  };
  [slider.min, slider.max] = ZOOM_SLIDER;
  slider.addEventListener('input', () => map.setZoom(+slider.value));
  map.on('zoom', () => mostra(map.getZoom()));
  mostra(map.getZoom());
}

// Aspetto della barra: apri/chiudi (ricordato nel browser), riflesso che segue il cursore e suggerimento laterale.
function collegaBarra(barra) {
  if (!barra) return;
  const lato = document.getElementById('btn-barra');
  const estendi = on => {
    barra.classList.toggle('esteso', on);
    if (!lato) return;
    lato.setAttribute('aria-expanded', String(on));
    lato.title = lato.ariaLabel = on ? t('barra.comprimi') : t('barra.espandi');
    lato.querySelector('.bm-et').textContent = on ? t('barra.riduci') : '';
  };
  let aperta = false;
  try { aperta = localStorage.getItem('dt-barra') === 'estesa'; } catch { /* storage non disponibile */ }
  estendi(aperta);
  lato?.addEventListener('click', () => {
    const on = !barra.classList.contains('esteso');
    estendi(on);
    try { localStorage.setItem('dt-barra', on ? 'estesa' : 'chiusa'); } catch { /* storage non disponibile */ }
  });
  // il title nativo diventa il suggerimento disegnato dal CSS; altri moduli lo riscrivono (3D, tema, Street View): si osserva
  const suggerimento = b => {
    if (!b.title) return;
    b.dataset.tip = b.title;
    b.removeAttribute('title');
  };
  barra.querySelectorAll('button').forEach(suggerimento);
  new MutationObserver(voci => voci.forEach(v => suggerimento(v.target))).observe(barra, { subtree: true, attributeFilter: ['title'] });
  barra.addEventListener('pointermove', e => {
    for (const [el, x, y] of [[barra, '--bx', '--by'], [e.target.closest('button'), '--mx', '--my']]) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      el.style.setProperty(x, `${e.clientX - r.left}px`);
      el.style.setProperty(y, `${e.clientY - r.top}px`);
    }
  }, { passive: true });
}

// Barra degli strumenti: vista iniziale, schermo intero, slider dello zoom sincronizzato con la mappa.
export function collegaStrumenti(map) {
  collegaBarra(document.getElementById('barra-strumenti'));
  const btnTema = document.getElementById('btn-tema');
  if (btnTema) collegaTema(btnTema);
  const btnSv = document.getElementById('btn-streetview');
  if (btnSv) collegaStreetView(map, btnSv);
  const btnPos = document.getElementById('btn-posizione');
  if (btnPos) collegaGeolocalizzazione(map, btnPos, segnala);
  collegaZoom(map);

  document.getElementById('btn-home')?.addEventListener('click', () => {
    map.flyTo({ center: CENTRO, zoom: ZOOM, bearing: 0, pitch: 0 });
  });
  document.getElementById('btn-fs')?.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  });
  const btn3d = document.getElementById('btn-3d');
  if (btn3d) {
    const segna3d = attivo => {
      btn3d.setAttribute('aria-pressed', String(attivo));
      btn3d.title = attivo ? t('strumenti.vista2d') : t('html.btn.3d');
    };
    document.addEventListener('vista3d', e => segna3d(e.detail));
    btn3d.addEventListener('click', () => {
      const casella = document.getElementById('strato-edifici3d');
      casella.checked = !btn3d.getAttribute('aria-pressed').includes('true');
      casella.dispatchEvent(new Event('change'));
    });
    // un permalink con inclinazione riapre direttamente in 3D
    if (map.getPitch() > 0) {
      const casella = document.getElementById('strato-edifici3d');
      casella.checked = true;
      casella.dispatchEvent(new Event('change'));
    }
  }
}

// Il pulsante arancione della barra di ricerca apre/chiude il tab «Filtri» della barra a sinistra (zona, linea, incidenti,
// foglio e particella). Sul tab compare il numero di filtri attivi, letto dalle chip sulla mappa.
export function collegaPannelloFiltri(bottone, esito) {
  const tab = document.getElementById('btn-gruppo-filtri');
  const sezione = document.getElementById('gruppo-filtri');
  if (!tab || !sezione) { bottone.hidden = true; return; }
  const chips = ['filtri-chips', 'filtri-linea-chips', 'filtri-incidenti-chips'].map(id => document.getElementById(id)).filter(Boolean);
  const aggiorna = () => {
    const aperto = !sezione.hidden;
    bottone.setAttribute('aria-expanded', String(aperto));
    if (!aperto) esito.hidden = true;
    const n = chips.reduce((tot, c) => tot + (c.hidden ? 0 : c.children.length), 0);
    for (const b of [tab, bottone]) { b.dataset.attivo = String(n > 0); b.dataset.n = String(n); }
  };
  new MutationObserver(aggiorna).observe(sezione, { attributes: true, attributeFilter: ['hidden'] });
  for (const c of chips) new MutationObserver(aggiorna).observe(c, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  bottone.addEventListener('click', () => {
    tab.click();
    if (!sezione.hidden) document.getElementById('f-circ').focus();
  });
  aggiorna();
}

// Tema chiaro (predefinito) o scuro dell'interfaccia: la scelta resta nel browser; lo script in <head> la applica prima del disegno.
function collegaTema(btn) {
  const radice = document.documentElement;
  const mostra = scuro => {
    btn.setAttribute('aria-pressed', String(scuro));
    btn.title = btn.ariaLabel = scuro ? t('strumenti.temaChiaro') : t('html.tema');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', scuro ? '#1c2128' : '#ffffff');
  };
  mostra(radice.dataset.tema === 'scuro');
  btn.addEventListener('click', () => {
    const scuro = radice.dataset.tema !== 'scuro';
    if (scuro) radice.dataset.tema = 'scuro'; else delete radice.dataset.tema;
    try { localStorage.setItem('dt-tema', scuro ? 'scuro' : 'chiaro'); } catch { /* storage non disponibile */ }
    mostra(scuro);
    document.dispatchEvent(new CustomEvent('tema', { detail: scuro }));
  });
}
