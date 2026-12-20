// Logo PalermoHub in basso a destra: un controllo della mappa, così MapLibre lo impila sopra la scala.
export const logoPalermoHub = () => ({
  onAdd() {
    const a = document.createElement('a');
    a.className = 'maplibregl-ctrl logo-pahub';
    a.href = 'https://palermohub.opendatasicilia.it/';
    a.title = 'https://palermohub.opendatasicilia.it/';
    a.target = '_blank'; a.rel = 'noopener';
    a.innerHTML = '<img src="img/pa_hub000.svg" alt="Palermo Hub" width="110" height="22">';
    this._el = a;
    return a;
  },
  onRemove() { this._el.remove(); },
});
