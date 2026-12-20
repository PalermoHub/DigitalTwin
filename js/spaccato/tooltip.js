// Il tooltip della mappa sopra gli elementi della pila. La mappa qui è nascosta, quindi invece di interrogarla si parte
// dalle proprietà dell'elemento puntato: stessi modelli, stesse voci di scheda, stesso disegno e stesso stile.
import { gruppoTooltipDi, disegnaVoceTooltip, tooltipAttivi } from '../core/tooltip.js';
import { modelliDaVoci, disegnaModelliScheda } from '../core/tooltip-scheda.js';
import { etichettaFeature } from '../core/strati-3d-modello.js';
import { t } from '../core/i18n.js';
import { svgIcona } from '../core/icone.js';

const DISTANZA = 14;

// prima il tooltip proprio del layer, poi quello ricavato dalla scheda, infine un'etichetta dalle proprietà
function contenuto(map, moduli, livelli, elemento, lngLat) {
  const p = elemento.proprieta;
  for (const id of livelli) {
    const gruppo = gruppoTooltipDi(id);
    const m = gruppo?.modello?.(p);
    if (!m?.titolo) continue;
    return disegnaVoceTooltip({
      ...m,
      icona: m.icona ?? gruppo.icona,
      sezione: m.sezione ?? gruppo.sezione,
      colore: gruppo.colore?.(p) ?? m.colore,
      campione: m.campione ?? gruppo.campione?.(p, id) ?? undefined,
    });
  }
  for (const modulo of moduli) {
    const id = modulo.scheda?.tooltip && modulo.scheda.layers.find(l => livelli.includes(l));
    if (!id) continue;
    const layer = map.getLayer(id);
    const f = { layer: { id }, source: layer?.source, sourceLayer: layer?.sourceLayer, properties: p };
    const modelli = modelliDaVoci(modulo.scheda.voci([f], lngLat), { acceso: () => true, escludi: modulo.scheda.senzaTooltip });
    if (modelli.length) return disegnaModelliScheda(modelli);
  }
  const e = etichettaFeature(p);
  if (!e) return null;
  return disegnaVoceTooltip(e.foglio ? { titolo: t('strati3d.particella', e) } : { titolo: e.titolo, sottotitolo: e.sotto });
}

const el = (tag, className, testo = '') => Object.assign(document.createElement(tag), { className, textContent: testo });

// il marchio di uno strato: l'icona che usa in mappa, se ne ha una
export function marchioDi(livelli = []) {
  const marchio = el('span', 'tooltip-marchio'); // i18n-ok: classe CSS
  marchio.style.background = 'var(--accent)'; // i18n-ok: variabile CSS
  marchio.innerHTML = svgIcona(livelli.map(gruppoTooltipDi).find(g => g?.icona)?.icona ?? 'mappa', 14) || svgIcona('mappa', 14);
  return marchio;
}

// l'intestazione dei tooltip della mappa: marchio colorato e nome. `marchio`: quello che il contenuto ha già, se c'è.
export function testata(nome, marchio = marchioDi()) {
  const testa = el('div', 'tooltip-testa'); // i18n-ok: classe CSS
  testa.append(marchio, el('span', 'tooltip-sezione', nome)); // i18n-ok: classe CSS
  return testa;
}

// stessa ossatura della mappa (`contenutoTooltip`): in testa il nome dello strato, una volta sola
function sezione(nome, nodo) {
  const voce = el('div', 'mappa-tooltip-sezione'); // i18n-ok: classe CSS
  if (nome) {
    const sua = nodo?.querySelector('.tooltip-testa');
    const marchio = sua?.querySelector('.tooltip-marchio');
    sua?.remove();
    voce.append(testata(nome, marchio));
  }
  if (nodo) voce.append(nodo);
  return voce;
}

export function creaTooltipPila(contenitore, map, moduli) {
  const box = Object.assign(document.createElement('div'), { className: 'maplibregl-popup mappa-tooltip strati3d-tooltip', hidden: true }); // i18n-ok: classi CSS
  const corpo = Object.assign(document.createElement('div'), { className: 'maplibregl-popup-content mappa-tooltip-corpo' }); // i18n-ok: classi CSS
  box.append(corpo);
  contenitore.append(box);
  let mostrato = null; // l'elemento di cui il riquadro ha già il contenuto
  const nascondi = () => { box.hidden = true; mostrato = null; };
  // in basso a destra del puntatore; se lì non c'è posto passa dall'altra parte
  const accanto = punto => {
    box.hidden = false;
    const { offsetWidth: w, offsetHeight: h } = box;
    const x = punto.x + DISTANZA + w > contenitore.clientWidth ? punto.x - DISTANZA - w : punto.x + DISTANZA;
    const y = punto.y + DISTANZA + h > contenitore.clientHeight ? punto.y - DISTANZA - h : punto.y + DISTANZA;
    box.style.transform = `translate(${Math.max(0, x)}px, ${Math.max(0, y)}px)`;
  };
  return {
    nascondi,
    // `punto` è in pixel rispetto al contenitore
    punta(elemento, livelli, lngLat, punto, strato) {
      if (!elemento || !tooltipAttivi()) return nascondi();
      if (elemento !== mostrato) {
        const nodo = contenuto(map, moduli, livelli, elemento, lngLat);
        if (!nodo && !strato) return nascondi();
        corpo.replaceChildren(sezione(strato, nodo));
        mostrato = elemento;
      }
      accanto(punto);
    },
    // sul bordo di un disco: il nome dello strato e, se ha elementi, l'invito a sceglierlo
    nomina(nome, invito, punto) {
      if (!nome || !tooltipAttivi()) return nascondi();
      const nota = invito ? Object.assign(document.createElement('div'), { textContent: invito }) : null;
      corpo.replaceChildren(sezione(nome, nota));
      mostrato = null;
      accanto(punto);
    },
  };
}
