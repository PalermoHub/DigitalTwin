// Il tooltip della mappa sopra gli elementi della pila. La mappa qui è nascosta, quindi invece di interrogarla si parte
// dalle proprietà dell'elemento puntato: stessi modelli, stesse voci di scheda, stesso disegno e stesso stile.
import { gruppoTooltipDi, disegnaVoceTooltip, tooltipAttivi } from '../core/tooltip.js';
import { modelliDaVoci, disegnaModelliScheda } from '../core/tooltip-scheda.js';
import { etichettaFeature } from '../core/strati-3d-modello.js';
import { t } from '../core/i18n.js';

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

// in testa il nome dello strato, come nel tooltip della vista «Strati in 3D»
function conStrato(nome, nodo) {
  const el = (tag, classe, testo = '') => Object.assign(document.createElement(tag), { className: classe, textContent: testo });
  const corpo = el('div', 'strati3d-tip'), sezione = el('div', 'strati3d-tip-sez qui'), testa = el('div', 'strati3d-tip-testa');
  testa.append(el('b', '', nome));
  sezione.append(testa);
  if (nodo) sezione.append(nodo);
  corpo.append(sezione);
  return corpo;
}

export function creaTooltipPila(contenitore, map, moduli) {
  const box = Object.assign(document.createElement('div'), { className: 'maplibregl-popup mappa-tooltip strati3d-tooltip', hidden: true }); // i18n-ok: classi CSS
  const corpo = Object.assign(document.createElement('div'), { className: 'maplibregl-popup-content mappa-tooltip-corpo strati-tooltip-corpo' }); // i18n-ok: classi CSS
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
        corpo.replaceChildren(strato ? conStrato(strato, nodo) : nodo);
        mostrato = elemento;
      }
      accanto(punto);
    },
    // sul bordo di un disco: il nome dello strato e, se ha elementi, l'invito a sceglierlo
    nomina(nome, invito, punto) {
      if (!nome || !tooltipAttivi()) return nascondi();
      const nota = invito ? Object.assign(document.createElement('div'), { textContent: invito }) : null;
      corpo.replaceChildren(conStrato(nome, nota));
      mostrato = null;
      accanto(punto);
    },
  };
}
