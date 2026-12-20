// I pannelli di destra Geoimage, Tema e Talia, comuni alla mappa e allo Spaccato: si costruiscono al primo uso.
import { t } from './i18n.js';
import { urlDati } from './config.js';
import { ICONE_RAIL } from './rail.js';
import { creaPannelloInterfaccia } from './pannello-interfaccia.js';
import { collegaSunto } from './chat-bot-sunto.js';
import { creaAzioni, posizioneBrowser, stratiAccesi } from './chat-bot-azioni.js';
import { luoghiPreparati } from './ricerca.js';
import { CHIAVE as CHIAVE_GEOIMAGE } from '../geoimage/archivio.js';
import { EVENTO_IMPORTO } from './filtri-parole.js';

// `filtra` e `cercaOggetti` usano la mappa di chi chiama e si leggono al momento della domanda.
export function creaPannelliExtra(map, { segnala, filtra, cercaOggetti }) {
  // Geoimage (circa 100 KB di moduli) si carica al primo clic sul suo tab, o all'avvio solo se c'è un progetto da ripristinare.
  const pannelloGeo = document.getElementById('geoimage-pannello');
  let geoPronto = null;
  const caricaGeoimage = () => geoPronto ??= import('../geoimage/index.js').then(({ collegaGeoimage }) => {
    const g = collegaGeoimage(map, pannelloGeo);
    window.dt.geoimage = g;
    return g;
  });
  const geoimage = {
    async apri() { // il pannello si apre subito, con un segnaposto che il modulo sostituisce appena caricato
      if (!geoPronto) pannelloGeo.textContent = t('app.caricamento');
      pannelloGeo.hidden = false;
      try { await caricaGeoimage(); } catch (e) { geoPronto = null; pannelloGeo.hidden = true; segnala(t('app.geoimage.errore', { msg: e.message })); }
    },
    chiudi() { pannelloGeo.hidden = true; },
    async ripristina() {
      let salvato = null;
      try { salvato = window.localStorage.getItem(CHIAVE_GEOIMAGE); } catch { /* storage bloccato: niente da ripristinare */ }
      if (salvato) (await caricaGeoimage().catch(() => null))?.ripristina();
    },
  };
  // Tema dell'interfaccia: il pannello si costruisce al primo clic sul suo tab; un tema salvato è già applicato dallo script in <head>
  const pannelloTema = document.getElementById('tema-ui-pannello');
  const temaUi = {
    apri() {
      if (!pannelloTema.childElementCount) creaPannelloInterfaccia(pannelloTema, { storage: window.localStorage, bottoneTema: document.getElementById('btn-tema'), segnala });
      pannelloTema.hidden = false;
    },
    chiudi() { pannelloTema.hidden = true; },
  };
  collegaSunto(); // il riassunto della scheda si ricorda anche prima che il Chat bot sia aperto
  // Chat bot: il pannello si costruisce al primo clic sul suo tab o sulla sua icona
  const pannelloChat = document.getElementById('chatbot-pannello');
  const chatBot = {
    async apri() {
      if (!pannelloChat.childElementCount) {
        const { creaChatBot } = await import('./chat-bot.js');
        // le ricerche che usano la mappa (zone, incendi, PAI, particelle) si collegano più sotto: qui si legge il valore al momento della domanda
        let classifica = null; // il file si scarica alla prima domanda che lo usa
        const azioni = creaAzioni({
          voci: luoghiPreparati, posizione: posizioneBrowser, attivi: () => stratiAccesi(document), filtra,
          classifica: () => (classifica ??= fetch(urlDati('popolazione/classifica.json')).then(r => { if (!r.ok) throw new Error('classifica'); return r.json(); }).catch(err => { classifica = null; throw err; })),
        });
        creaChatBot(pannelloChat, { azioni, cercaOggetti });
      }
      pannelloChat.hidden = false;
    },
    chiudi() { pannelloChat.hidden = true; },
  };
  const voci = [
    { id: 'geoimage', etichetta: t('app.rail.geoimage'), pannello: pannelloGeo, apri: geoimage.apri, chiudi: geoimage.chiudi },
    { id: 'tema', etichetta: t('app.rail.tema'), pannello: pannelloTema, apri: temaUi.apri, chiudi: temaUi.chiudi },
    { id: 'chatbot', etichetta: t('app.rail.chatbot'), pannello: pannelloChat, apri: chatBot.apri, chiudi: chatBot.chiudi },
  ];
  return { voci, geoimage, chatBot, pannelloChat };
}

// I filtri scritti a parole nel Chat bot: importo per PNRR e opere, anno e gravità per gli incidenti. Restituisce la funzione che li toglie.
export const creaFiltraParole = filtroIncidenti => f => {
  const accendi = id => {
    const casella = document.getElementById(`strato-${id}`);
    if (casella && !casella.checked && !casella.disabled) { casella.checked = true; casella.dispatchEvent(new Event('change', { bubbles: true })); }
  };
  if (f.strato === 'incidenti') {
    filtroIncidenti.imposta({ anno: f.anno ? String(f.anno) : '', gravita: f.gravita ?? '' });
    return () => filtroIncidenti.imposta({ anno: '', gravita: '' });
  }
  accendi(f.strato);
  document.dispatchEvent(new CustomEvent(EVENTO_IMPORTO, { detail: { strato: f.strato, min: f.min, max: f.max } }));
  return () => document.dispatchEvent(new CustomEvent(EVENTO_IMPORTO, { detail: { strato: f.strato, min: null, max: null } }));
};

// Su telefono la barra laterale non c'è: i pannelli si aprono dal foglio «Strati». `tab` è la barra in basso, dove c'è.
export function pulsantiPannelliTelefono(rail, tab) {
  // su mobile la barra laterale non c'è: Geoimage si apre dal pannello Strati
  const btnGeo = Object.assign(document.createElement('button'), { type: 'button', id: 'btn-geoimage-m', className: 'btn-pannello-mobile', title: t('html.geoimage.aria') });
  btnGeo.innerHTML = `${ICONE_RAIL.geoimage}<span class="et">Geoimage</span>`;
  btnGeo.addEventListener('click', () => { tab?.imposta(null); rail.commuta('geoimage'); });
  const btnTema = Object.assign(document.createElement('button'), { type: 'button', id: 'btn-tema-ui-m', className: 'btn-pannello-mobile', title: t('html.temaUi.aria') });
  btnTema.innerHTML = `${ICONE_RAIL.tema}<span class="et">${t('app.rail.tema')}</span>`;
  btnTema.addEventListener('click', () => { tab?.imposta(null); rail.commuta('tema'); });
  const btnChat = Object.assign(document.createElement('button'), { type: 'button', id: 'btn-chatbot-m', className: 'btn-pannello-mobile', title: t('html.chatbot.aria') });
  btnChat.innerHTML = `${ICONE_RAIL.chatbot}<span class="et">${t('app.rail.chatbot')}</span>`;
  btnChat.addEventListener('click', () => { tab?.imposta(null); rail.commuta('chatbot'); });
  // il catalogo RNDT sta tra i riquadri di «Aggiungi»; l'elenco dei layer RNDT aggiunti è in cima al suo pannello
  const btnCatalogo = Object.assign(document.createElement('button'), { type: 'button', id: 'btn-rndt-m', className: 'btn-pannello-mobile', title: t('html.btn.rndt') });
  btnCatalogo.innerHTML = `${ICONE_RAIL.rndt}<span class="et">${t('html.btn.rndt.aria')}</span>`;
  btnCatalogo.addEventListener('click', () => { tab?.imposta(null); rail.commuta('rndt'); });
  return [btnCatalogo, btnGeo, btnTema, btnChat];
}
