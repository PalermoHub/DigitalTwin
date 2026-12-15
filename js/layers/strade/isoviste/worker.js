// Web Worker delle isoviste (type: module). Riceve {id, parti, pezzi, urls}, risponde {id, punti, scartati, fuori} o {id, errore}.
// `urls` = indirizzi dei dati, calcolati dal thread principale con urlDati(): qui non c'è accesso alla configurazione dell'app.
import { CONFIG } from './config.js';
import { creaLettore, strada } from './tile.js';
import { calcolaVia } from './calcolo.js';

let lettori = null;
const unaVolta = url => { let p = null; return () => (p ||= fetch(url)
  .then(r => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); })
  .catch(e => { p = null; throw e; })); };
function prepara(urls) {
  if (lettori) return lettori;
  const f = k => unaVolta(urls[k]);
  return (lettori = {
    edifici: creaLettore(urls.edificato, { zoom: CONFIG.zoom, strato: CONFIG.stratoEdifici }),
    strade: creaLettore(urls.walkably, { zoom: CONFIG.zoomStrade, strato: CONFIG.stratoStrade, trasforma: strada }),
    confini: f('confini'), osm: f('osm'), luoghi: f('luoghi'), segnalati: f('segnalati'), accessi: f('accessi'), civici: f('civici'),
  });
}

self.onmessage = async ({ data: { id, parti, pezzi, urls } }) => {
  try {
    const L = prepara(urls);
    // il comune è l'unione delle circoscrizioni: fuori non ci sono edifici nei tile
    const [t, osm, luoghi, segnalati, accessi, civici] = await Promise.all([L.confini(), ...[L.osm, L.luoghi, L.segnalati, L.accessi, L.civici].map(f => f().catch(() => null))]);
    const comune = t.features.filter(f => f.properties.livello === 'circ').map(f => f.geometry);
    const r = await calcolaVia({ parti, pezzi }, L.edifici, CONFIG, quota => self.postMessage({ id, quota }), comune, { osm, luoghi, leggiStrade: L.strade, segnalati, accessi, civici });
    self.postMessage({ id, ...r });
  } catch (e) {
    self.postMessage({ id, errore: String(e?.message || e) });
  }
};
