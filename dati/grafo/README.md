# Grafo spaziale degli edifici (piano B)

Collegamenti tra gli edifici di Palermo e gli strati del Digital Twin, calcolati per sovrapposizione
geometrica: nessun database, solo file JSON statici letti dal browser.

## File

| File | Contenuto |
|---|---|
| `meta.json` | Metadati: numero di edifici, blocchi, soglie (`tau`, `max_civico_m`), copertura, fonti e licenze, data di generazione. |
| `edifici/<fid % blocchi>.json` | Record per edificio (chiave = `fid`): particelle (`pa`), civici (`cv`), zona PRG (`zto`), centro storico (`ns`), vincoli (`va`), zona OMI (`omi`), sezione di censimento (`sz`). Oggi **nessuna pagina li legge**: servono al fascicolo dell'edificio (piano B2), non ancora realizzato. |
| `tabella_edifici.json` | Tabella «Edifici e collegamenti»: `colonne` + `righe` (una riga per edificio, 111.844 righe), con un punto interno per edificio. Scaricata solo su richiesta dalla Tabella dei dati. |
| `flussi/` | Fascicolo-flusso per la pagina `mappa-edificio.html`: temi, affidabilità, motivi e fonti per ogni edificio. Formato e rigenerazione in `flussi/README.md`. |

## Rigenerazione

```bash
python3 scripts/grafo/esporta.py
```

Richiede gli strati sorgente indicati in `meta.json`; rifiuta di scrivere se la copertura di sezioni di
censimento e zone PRG è sotto il 90%. La data in `meta.json` dice a quando risalgono i collegamenti:
rilanciare solo quando cambia uno strato.

## Licenze e limiti

Dati derivati, calcolati per sovrapposizione geometrica da strati comunali, regionali e ISTAT; le fonti
d'origine e le loro licenze sono in `meta.json` e in `NOTICE.md` (tra cui l'Agenzia delle Entrate —
Osservatorio del Mercato Immobiliare, zone OMI, CC BY 4.0). Metodo di abbinamento ripreso da
[pykci](https://github.com/hcu-cml/pykci) (MIT), riscritto da zero.

I collegamenti sono **informativi, senza valore legale**: una cella vuota significa nessun collegamento
calcolato, non assenza certa.
