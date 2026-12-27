// Invito a installare il sito come app, solo da telefono: da app il browser non mostra le sue barre e la mappa guadagna spazio.
// Su Chrome/Edge Android usa il prompt nativo (beforeinstallprompt); su iPhone e dove il prompt non arriva spiega i passi a mano.
// Non compare se il sito è già aperto come app; «Non ora» o l'installazione riuscita lo spengono per sempre. Con ?installa=1 compare sempre (per provarlo).
import { t } from './i18n.js';
export const CHIAVE_INSTALLA = 'dt.installa.no';
export const CHIAVE_VISITE = 'dt.visite';
export const RITARDO_INSTALLA = 12000; // dopo l'invito a toccare la mappa, per non sovrapporli

export function collegaInstallazione(doc, win, archivio, { ritardo = RITARDO_INSTALLA, adesso = (f, ms) => win.setTimeout(f, ms) } = {}) {
  let spento = false;
  try { spento = archivio?.getItem(CHIAVE_INSTALLA) === '1'; } catch { /* storage bloccato: l'invito si mostra */ }
  const app = win.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen)').matches || win.navigator?.standalone === true;
  const telefono = win.matchMedia?.('(max-width: 720px), (pointer: coarse)').matches; // anche con «sito desktop» attivo sul telefono
  const forzato = /[?&]installa=1(&|$)/.test(win.location?.search ?? ''); // prova: mostra l'invito comunque
  let visite = 2; // senza storage non si sa: vale come visita successiva
  try {
    if (archivio) {
      visite = (Number(archivio.getItem(CHIAVE_VISITE)) || 0) + 1;
      archivio.setItem(CHIAVE_VISITE, String(visite));
    }
  } catch { visite = 2; }
  if (!forzato && (spento || app || !telefono || visite < 2)) return null; // alla prima visita bastano cookie e invito
  let proposta = win.dtInstalla ?? null; // l'evento può arrivare prima di questo modulo: lo cattura un piccolo script in mappa.html
  win.addEventListener('beforeinstallprompt', e => { e.preventDefault(); proposta = e; });
  const ios = /iPhone|iPad|iPod/.test(win.navigator?.userAgent ?? '');
  adesso(function proponi() {
    if (doc.querySelector?.('.invito-installa')) return;
    if (!forzato && doc.querySelector?.('#dt-consenso, .invito-clic')) return adesso(proponi, ritardo); // un avviso per volta
    proposta = win.dtInstalla ?? proposta;
    const radice = doc.createElement('div');
    radice.className = 'invito-installa';
    radice.setAttribute('role', 'dialog');
    radice.setAttribute('aria-label', t('installa.titolo'));
    const testo = doc.createElement('p');
    testo.textContent = t('installa.perche');
    const passi = doc.createElement('p');
    passi.className = 'invito-installa-passi';
    passi.textContent = t(ios ? 'installa.passi.ios' : 'installa.passi.android');
    const installa = doc.createElement('button');
    installa.type = 'button';
    installa.className = 'invito-installa-si';
    installa.textContent = t('installa.installa');
    const no = doc.createElement('button');
    no.type = 'button';
    no.className = 'invito-installa-no';
    no.textContent = t('installa.no');
    const azioni = doc.createElement('div');
    azioni.append(...(proposta ? [installa, no] : [no]));
    radice.append(testo, ...(proposta ? [] : [passi]), azioni);
    doc.body.append(radice);
    const chiudi = () => radice.remove();
    const ricorda = () => { try { archivio?.setItem(CHIAVE_INSTALLA, '1'); } catch { /* si ripresenta al prossimo avvio */ } };
    installa.addEventListener('click', async () => {
      chiudi();
      proposta.prompt();
      const scelta = await proposta.userChoice?.catch(() => null);
      if (scelta?.outcome === 'accepted') ricorda(); // se annulla, l'invito può tornare
    });
    no.addEventListener('click', () => { chiudi(); ricorda(); });
    win.addEventListener('appinstalled', () => { chiudi(); ricorda(); });
  }, ritardo);
  return true;
}
