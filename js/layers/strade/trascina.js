// Pupazzetto della legenda da trascinare sulla mappa: un fantasma segue il puntatore e, al rilascio sopra la mappa, chiama `alRilascio(lngLat)`.
// `occupato(true|false)` segnala alla scheda che il rilascio non deve aprirla (vedi window.dt.clicRiservato).
export function trascinaSullaMappa(el, mappa, { svg, larghezza = 26, altezza = 40, pronto = () => true, alRilascio, occupato = () => {} }) {
  el.addEventListener('pointerdown', ev => {
    if (!pronto() || (ev.button !== undefined && ev.button !== 0)) return;
    ev.preventDefault();
    occupato(true);
    const g = document.createElement('div');
    g.innerHTML = svg;
    g.style.cssText = `position:fixed;z-index:9999;width:${larghezza}px;height:${altezza}px;pointer-events:none;filter:drop-shadow(0 2px 2px rgba(0,0,0,.45));transform:translate(-${larghezza / 2}px,-${altezza}px)`;
    document.body.append(g);
    const muovi = e => { g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px'; };
    muovi(ev);
    const fine = e => {
      removeEventListener('pointermove', muovi); removeEventListener('pointerup', fine); removeEventListener('pointercancel', fine);
      g.remove();
      const r = mappa.getCanvas().getBoundingClientRect();
      if (e.type === 'pointerup' && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
        const sopra = document.elementFromPoint(e.clientX, e.clientY);
        if (sopra && mappa.getContainer().contains(sopra)) alRilascio(mappa.unproject([e.clientX - r.left, e.clientY - r.top]));
      }
      setTimeout(() => occupato(false), 0);  // dopo il gestore della scheda, che deve ancora vedere il rilascio come riservato
    };
    addEventListener('pointermove', muovi); addEventListener('pointerup', fine); addEventListener('pointercancel', fine);
  });
}
