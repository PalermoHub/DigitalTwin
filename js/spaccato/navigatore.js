// Il navigatore della pila: bussola, joystick e pulsanti della vista «Strati in 3D», la guida ai comandi, la tastiera e i
// pulsanti «Gira» e «Dall'alto». Le velocità si applicano alla scena a ogni fotogramma, solo finché qualcosa si muove.
import { creaNavigatore, creaGuida } from '../core/strati-3d-navigatore.js';
import { ASSI, assiDaTasti, tastoDiMoto, sommaAssi, avvicina } from '../core/strati-3d-modello.js';
import { t } from '../core/i18n.js';

const GUIDA_VISTA = 'dt-spaccato-guida'; // la guida si apre da sola solo la prima volta
const GIRO_LIBERO = 8 / 75; // «Gira»: 8 gradi al secondo, in frazione della velocità dell'asse
const PAUSA = 2500; // dopo un gesto il giro automatico aspetta

export function creaNavigazione(contenitore, { scena, attiva, gira: bGira, alto: bAlto }) {
  const assiUI = Object.fromEntries(ASSI.map(a => [a, 0]));
  const vel = { ...assiUI };
  const premuti = new Set();
  const fisici = new Map(); // tasto premuto → tasto di moto che conta (per + e - sotto)
  let maiuscolo = false, girando = false, dallAlto = false, fotogramma = 0, prima = 0, ultimoGesto = 0;

  const passo = ora => {
    const dt = Math.min(0.05, Math.max(0, (ora - prima) / 1000));
    prima = ora;
    const scopo = sommaAssi(assiDaTasti(premuti, maiuscolo), assiUI);
    avvicina(vel, scopo, dt);
    const libero = girando && ora - ultimoGesto > PAUSA ? GIRO_LIBERO : 0;
    if (libero || ASSI.some(a => vel[a])) scena()?.muovi({ ...vel, gira: vel.gira + libero }, dt);
    fotogramma = girando || ASSI.some(a => vel[a] || scopo[a]) ? requestAnimationFrame(passo) : 0;
  };
  const avvia = () => {
    if (fotogramma) return;
    prima = performance.now();
    fotogramma = requestAnimationFrame(passo);
  };
  // i pulsanti tenuti scrivono l'asse dentro il proprio gestore: il ciclo parte subito dopo
  const sveglia = () => queueMicrotask(avvia);
  const gesto = () => { ultimoGesto = performance.now(); sveglia(); };

  const mostraGuida = si => {
    guida.hidden = !si;
    if (si) guida.querySelector('button')?.focus();
    else try { localStorage.setItem(GUIDA_VISTA, '1'); } catch { /* senza storage la guida tornerà la prossima volta */ }
  };
  const segnaAlto = si => {
    dallAlto = si;
    bAlto.textContent = t(si ? 'strati3d.in3d' : 'strati3d.alto');
  };
  const nav = creaNavigatore({
    assi: assiUI,
    gira: gradi => scena()?.ruota(gradi),
    nord: () => scena()?.nord(),
    centra: () => { segnaAlto(false); scena()?.centra(); },
    guida: () => mostraGuida(guida.hidden),
    gesto,
  });
  const guida = creaGuida(() => mostraGuida(false), 'spaccato.guida');
  contenitore.append(nav.radice, guida);
  for (const evento of ['pointerdown', 'keydown']) nav.radice.addEventListener(evento, gesto);
  contenitore.addEventListener('pointerdown', () => { ultimoGesto = performance.now(); });
  contenitore.addEventListener('wheel', () => { ultimoGesto = performance.now(); }, { passive: true });

  bGira.addEventListener('click', () => {
    girando = !girando;
    bGira.setAttribute('aria-pressed', String(girando));
    ultimoGesto = 0;
    avvia();
  });
  bAlto.addEventListener('click', () => { segnaAlto(!dallAlto); scena()?.dallAlto(dallAlto); });

  // tastiera: i tasti di moto contano finché sono premuti
  const codiceDi = ev => (ev.key === '+' ? 'NumpadAdd' : ev.key === '-' ? 'NumpadSubtract' : ev.code);
  document.addEventListener('keydown', ev => {
    maiuscolo = ev.shiftKey;
    // nei pannelli le frecce scorrono il contenuto
    if (!attiva() || ev.target.closest?.('input, select, textarea, #scheda, #sp-strati, #rndt-pannello') || ev.ctrlKey || ev.metaKey || ev.altKey) return; // i18n-ok: selettori CSS
    if (ev.key === '?') return mostraGuida(guida.hidden);
    const code = codiceDi(ev);
    if (!tastoDiMoto(code)) return;
    ev.preventDefault();
    premuti.add(code);
    fisici.set(ev.code, code);
    gesto();
  });
  document.addEventListener('keyup', ev => { maiuscolo = ev.shiftKey; premuti.delete(fisici.get(ev.code) ?? ev.code); fisici.delete(ev.code); });
  const lascia = () => { premuti.clear(); fisici.clear(); for (const a of ASSI) assiUI[a] = 0; };
  window.addEventListener('blur', lascia);

  return {
    orienta: nav.orienta,
    // alla prima apertura della pila la guida si mostra da sé
    apri() {
      let vista = null;
      try { vista = localStorage.getItem(GUIDA_VISTA); } catch { /* storage bloccato: la guida si mostra */ }
      if (!vista) mostraGuida(true);
    },
    // vero se c'era la guida aperta: Esc chiude prima quella
    chiudiGuida() {
      if (guida.hidden) return false;
      mostraGuida(false);
      return true;
    },
    ferma() {
      girando = false;
      bGira.setAttribute('aria-pressed', 'false');
      segnaAlto(false);
      lascia();
      for (const a of ASSI) vel[a] = 0;
      cancelAnimationFrame(fotogramma);
      fotogramma = 0;
    },
  };
}
