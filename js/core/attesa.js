// Loader delle attese lunghe in 3D: tre anelli, titolo, passo in corso e barra con l'avanzamento vero.
export function creaAttesa(titolo) {
  const crea = (tag, classe) => Object.assign(document.createElement(tag), { className: classe });
  const nodo = crea('div', 'attesa'), anelli = crea('div', 'attesa-anelli'), nome = crea('p', 'attesa-titolo');
  const testo = crea('p', 'attesa-testo'), binario = crea('div', 'attesa-binario'), barra = crea('div', 'attesa-barra');
  anelli.append(crea('i', ''), crea('i', ''), crea('i', ''));
  anelli.ariaHidden = binario.ariaHidden = 'true';
  nome.textContent = titolo;
  binario.append(barra);
  nodo.append(anelli, nome, testo, binario);
  return {
    nodo,
    avanza(passo, frazione) {
      testo.textContent = passo;
      barra.style.width = `${Math.round(Math.min(Math.max(frazione, 0), 1) * 100)}%`;
    },
  };
}
