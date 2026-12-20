// Il tasto «Strati 3D» (barra degli strumenti e, su telefono, foglio Strati): apre lo Spaccato con ciò che è acceso
// sulla mappa. Attivo con almeno uno strato.
import { t } from './i18n.js';
import { salvaPassaggio, raggioDaVista, conLink } from './passaggio-3d.js';

export function collegaTasto3d(map, bottoni) {
  bottoni = bottoni.filter(Boolean);
  if (!bottoni.length) return;
  const aggiorna = () => {
    const n = document.querySelectorAll('input[id^="strato-"]:checked').length;
    for (const b of bottoni) {
      b.disabled = n === 0;
      b.title = b.ariaLabel = n ? t('html.btn.strati3d') : t('strati3d.nessuno');
    }
  };
  document.addEventListener('change', e => { if (e.target.matches?.('input[type=checkbox]')) aggiorna(); });
  aggiorna();
  const apri = () => {
    let salvato = false;
    try {
      const riquadro = map.getContainer();
      const vista = raggioDaVista({ lat: map.getCenter().lat, zoom: map.getZoom(), larghezza: riquadro.clientWidth, altezza: riquadro.clientHeight });
      salvato = salvaPassaggio(window.sessionStorage, window.dt.condivisione.stato().stato, vista);
    } catch (e) {
      console.warn('strati 3D:', e); // i18n-ok: messaggio solo per la console
    }
    // anche senza stato lo Spaccato si usa da sé, ma avvisa che layer e filtri non sono arrivati
    const pagina = conLink('spaccato.html', location.search);
    location.assign(salvato ? pagina : `${pagina}${pagina.includes('?') ? '&' : '?'}perso=1`);
  };
  for (const b of bottoni) b.addEventListener('click', apri);
}
