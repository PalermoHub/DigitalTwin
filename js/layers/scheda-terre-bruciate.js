// Modello puro della scheda «Terre bruciate»: una particella catastale di Palermo percorsa dal fuoco e i divieti dell'art. 10 della L. 353/2000.
// Dati: terre-bruciate.json (schede.json del «Catasto delle terre bruciate»). Lo stato dipende dalla data di riferimento `rif` (oggi).
import { righe } from '../core/scheda-util.js';
import { localeIntl, t, tn } from '../core/i18n.js';
import { VINCOLI, anniBruciati, avvenuto, diBordo, nomeFoglio, scadenza, scomponi, stato } from './terre-bruciate-regole.js';
import { dataIt } from './scheda-incendi.js';

export const FONTE = "Fonte: Corpo Forestale della Regione Siciliana (SIF), perimetri degli incendi; Agenzia delle Entrate, particelle catastali (CC BY 4.0); metodo e codice: PalermoHub/catasto_terre_bruciate. Non è una certificazione: il vincolo va confermato con il catasto incendi approvato dal Comune. Nel confronto della fonte con gli elenchi del Comune di Palermo (incendi 2022, 2023 e 2025; verifica del 14/12/2026) questa mappa ritrova il 70,8% delle particelle elencate (soglia di qualità 90%), e il 91,7% di quelle che indica è nell'elenco. Non distingue boschi e pascoli: i divieti di pascolo, caccia e raccolta valgono solo per i boschi.";

export const MAPPA_DETTAGLIO = 'https://palermohub.opendatasicilia.it/terre_percorse_fuoco.html';
export const LINK_DETTAGLIO = { testo: 'Terre percorse dal fuoco: mappa di dettaglio', url: MAPPA_DETTAGLIO, icona: 'esterno', suggerimento: 'Mappa di PalermoHub con tutta la Sicilia, la ricerca per foglio e particella e le schede dei comuni' };

const STATO = { edificazione: 'Divieto di edificazione', destinazione: 'Solo destinazione d’uso non modificabile', scaduto: 'Vincoli scaduti' };
export const etichettaStato = s => STATO[s] ?? null;

const num = (v, d = 1) => Number(v).toLocaleString(localeIntl(), { minimumFractionDigits: 0, maximumFractionDigits: d });
// Una particella è piccola: sotto un ettaro i metri quadrati dicono di più
const superficie = mq => (mq >= 10000 ? `${num(mq / 1e4, 2)} ha` : `${num(mq, 0)} m²`);

export const titoloParticella = rif => {
  const { foglio, particella } = scomponi(rif);
  return t('terre.titolo', { particella, foglio: nomeFoglio(foglio) });
};

// Per ogni divieto l'ultimo giorno, fra gli incendi già avvenuti: «fino al…» se vale ancora, «scaduto il…» altrimenti.
export function divieti(voci, incendi, rif) {
  return VINCOLI.map(v => {
    const fine = voci.map(([oid]) => incendi[oid]).filter(i => avvenuto(i, rif)).map(i => scadenza(i, v.anni)).sort().at(-1);
    if (!fine) return null;
    const testo = fine >= rif ? t('terre.fino', { data: dataIt(fine) }) : t('terre.scaduto', { data: dataIt(fine) });
    return { vincolo: v, fine, valido: fine >= rif, testo: v.su === 'boschi' ? `${testo} ${t('terre.soloBoschi')}` : testo };
  }).filter(Boolean);
}

function elementoIncendio([oid, mq, pct, sottile], incendi) {
  const i = incendi[oid];
  return {
    titolo: i.localita?.trim() ? t('terre.incendioA', { luogo: i.localita.trim() }) : t('terre.incendioAnno', { anno: i.anno }),
    anteprima: dataIt(i.data) ?? String(i.anno),
    righe: righe([
      ['Data', dataIt(i.data) ?? t('terre.senzaData', { anno: i.anno })], ['Località', i.localita?.trim()],
      ['Superficie dell’incendio', i.ha != null ? `${num(i.ha, 2)} ha` : null],
      ['Parte della particella percorsa', `${superficie(mq)} (${num(pct)}%)`],
      ['Avviso', diBordo([oid, mq, pct, sottile]) ? t('terre.bordo') : null],
      ['ID SIF', i.id],
    ]),
  };
}

export function voceTerreBruciate(rif, dati, oggi) {
  const s = dati.particelle[rif];
  if (!s) return null;
  const st = stato(s.incendi, dati.incendi, oggi);
  const anni = anniBruciati(s.incendi, dati.incendi, oggi);
  const incendi = [...s.incendi].filter(([oid]) => avvenuto(dati.incendi[oid], oggi))
    .sort((a, b) => (dati.incendi[b[0]].data ?? `${dati.incendi[b[0]].anno}`).localeCompare(dati.incendi[a[0]].data ?? `${dati.incendi[a[0]].anno}`));
  const elementi = incendi.map(v => elementoIncendio(v, dati.incendi));
  return {
    chiave: `terrebruciate:${rif}`, peso: 7, strato: 'terre-bruciate', titolo: titoloParticella(rif), icona: 'incendio', sempre: true,
    badge: etichettaStato(st) ?? undefined,
    gruppi: [
      { righe: righe([
        ['Riferimento catastale', rif], ['Stato del vincolo', etichettaStato(st)], ['Superficie percorsa dal fuoco', superficie(s.bruciati)],
        ['Superficie della particella', superficie(s.mq)], ['Anni di incendio', anni.join(', ')],
      ]) },
      { titolo: 'Divieti (L. 353/2000, art. 10)', righe: righe(divieti(s.incendi, dati.incendi, oggi).map(d => [d.vincolo.nome, d.testo])) },
      ...(elementi.length === 1 ? [{ titolo: 'Incendio', righe: elementi[0].righe }] : []),
    ],
    ...(elementi.length > 1 && { accordion: {
      icona: 'incendio', suggerimento: 'Seleziona un incendio per vedere i dettagli',
      riassunto: tn('terre.incendiSullaParticella', elementi.length), elementi,
    } }),
    link: [LINK_DETTAGLIO],
    fonte: FONTE,
  };
}

// Popup e tooltip: poche righe, il resto sta nella scheda.
export function modelloPopup(rif, dati, oggi) {
  const s = dati.particelle[rif];
  const st = s ? stato(s.incendi, dati.incendi, oggi) : null;
  return {
    titolo: titoloParticella(rif), sottotitolo: etichettaStato(st) ?? null,
    righe: righe(s ? [['Superficie percorsa dal fuoco', superficie(s.bruciati)], ['Anni di incendio', anniBruciati(s.incendi, dati.incendi, oggi).join(', ')]] : []),
  };
}
