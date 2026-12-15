# Terre bruciate (Palermo)

Particelle catastali di Palermo percorse dal fuoco dal 2010 e divieti dell'art. 10 della L. 353/2000.
**Non è una certificazione**: il vincolo va confermato con il catasto incendi approvato dal Comune.

| File | Contenuto |
|---|---|
| `particelle.pmtiles` | Solo le 5.482 particelle bruciate, strato `particelle`, zoom 10–16. Campi: `rif` (riferimento catastale, es. `G273_000100.1037`), `fine_edificazione` e `fine_destinazione` (ultimo giorno dei divieti di 10 e 15 anni, AAAAMMGG), `anni_incendio` (anni distinti), `ultimo_anno` |
| `terre-bruciate.json` | Per ogni particella gli incendi che la toccano `[id incendio, m² percorsi, % della particella, contatto di bordo]`, e l'elenco degli incendi (id SIF, data, località, ettari) |

**Fonti.** Perimetri degli incendi: Corpo Forestale della Regione Siciliana (SIF). Particelle: Agenzia delle Entrate, CC BY 4.0. Metodo e dati intermedi: [PalermoHub/catasto_terre_bruciate](https://github.com/PalermoHub/catasto_terre_bruciate) (MIT).

**Qualità (verifica del 14/12/2026, nel repository sorgente).** Confrontata con gli elenchi del Comune di Palermo (incendi 2022, 2023, 2025) la mappa ritrova il 70,8% delle particelle elencate (soglia di qualità 90%) e il 91,7% di quelle che indica è nell'elenco. Non distingue boschi e pascoli.

**Aggiornamento (a mano).** Rigenerare i dati nel repository `catasto_terre_bruciate` (`scripts/elabora_sicilia.py`), poi qui `python3 scripts/terre_bruciate.py` (opzione `--sorgente` per un'altra cartella). Lo script non tocca i file se la sorgente non supera i controlli (codice comune, bbox, soglia di particelle). Poi `git add -f dati/terre-bruciate/`, bump di `VERSIONE` in `sw.js`.
**Stato oggi.** Il colore e lo stato si calcolano nel browser con la data di oggi (`fine_*` nei tile): i divieti scadono da soli, i file cambiano solo quando cambiano gli incendi o il catasto.
