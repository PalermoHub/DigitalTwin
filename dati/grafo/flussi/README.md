# Flussi dell'edificio

Dati della pagina `mappa-edificio.html`: per ogni edificio, che cosa le fonti dell'app
permettono di attribuirgli, con il tema, il livello di affidabilità, il motivo e la fonte.

| File | Contenuto |
|---|---|
| `meta.json` | Fonti (nome, data, licenza, link), temi, affidabilità, motivi, usi dell'edificato, descrizioni delle zone PRG, «che cosa non sappiamo», ordine degli indici usati nei blocchi. |
| `<fid % 128>.json` | `edifici` (una voce per `fid`) ed `entita` (solo quelle usate dai suoi edifici). |
| `indice.json` | Ricerca per indirizzo: `[fid, luogo, circoscrizione, quartiere]` per i 19.614 edifici con un civico. |
| `insieme.json` | Il grafo della città intera: conteggi per fonte, tema e affidabilità, più gli esempi con cui cominciare (fid, nome, tipo e, se c'è, la foto). |
| `zone_prg.json` | Codice ZTO → descrizione del PRG 2004 (rigenerabile dal gpkg, che non sta in git). |

## Formato di un edificio

```json
"56631": {
  "p": [13.36345, 38.11738], "l": "VIA ROMA 205; VIA ROMA 209", "c": "I",
  "q": "Tribunali-Castellammare", "u": "Castellammare o Loggia",
  "a": 20.5, "m": 730.0, "o": "COM4", "ps": 1.0,
  "attr": [[6, "pa:352/1234", 1, "pa:63", 3], [6, "zto:B3", 0, "", 4]]
}
```

Le entità possono avere `foto` (un percorso o un elenco di percorsi, es. monumenti, PEBA e
Crociferi) e `url` (la scheda della fonte): la pagina le mostra nella scheda dell'edificio.

`attr` è `[tema, entità, affidabilità, motivo, fonte, condivisa_con?]`: i primi tre e la
fonte sono indici negli array `ordine_temi`, `ordine_affidabilita`, `ordine_fonti` di
`meta.json`; `motivo` è un codice di `meta.motivi` (es. `pa:63`, `zona_omi`, `mef`).
`condivisa_con` c'è solo quando lo stesso dato è attribuito ad altri edifici.

Il record tecnico (altezza, impronta, uso, coordinate), la stima dei residenti e la voce
«che cosa non sappiamo» non stanno in `attr`: la pagina li ricava dai campi del record,
così non si ripetono tre volte per ognuno dei 111.844 edifici.

## Rigenerazione

```bash
python3 scripts/flussi_edifici.py
```

Lo script, come `scripts/grafo/`, resta in locale e non sta nel repository: i blocchi qui
sopra sono il prodotto pubblicato. Legge i collegamenti già calcolati dal grafo (`dati/grafo/edifici/`) e gli abbinamenti di
monumenti, scuole, seggi, uffici, MEF, PEBA e camminabilità. Per i residenti stimati serve
`edificato_pop.geojson` del progetto `palermo_popolazione` (cartella sorella); senza, gli
edifici restano senza `ps` e il resto si genera lo stesso. Per rigenerare le descrizioni
delle zone PRG dal gpkg: `--prg-gpkg dati/prg-vincoli/Variente_Generale_PRG_2004.gpkg`.

Rilanciare solo quando cambia uno strato sorgente: la data in `meta.json` dice a quando
risalgono i collegamenti.

## Limiti

Sono dati derivati per sovrapposizione geometrica e abbinamento già esistente: informativi
e senza valore legale. **Vuoto non è no**: una voce assente significa che nessuna fonte
consultata lo dice, non che la cosa non esista. Non ci sono appartamenti, interni, nomi
degli abitanti, proprietari privati, attività private, anno di costruzione o classe
energetica: l'elenco è in `meta.non_noto` e la pagina lo mostra sempre.

Licenze: CC BY 4.0 per i dati comunali, regionali, ISTAT, MEF e OMI; ODbL 1.0 per Walkably
e OpenStreetMap. Il dettaglio è in `meta.fonti` e in `NOTICE.md`.
