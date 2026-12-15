"""Copia nel Digital Twin i dati di «Salite e discese di Palermo» (repository locale `analisi_strade`, PalermoHub).

Uso: python3 scripts/analisi_strade.py [--sorgente ../analisi_strade]

Scrive in dati/analisi-strade/:
  rete.geojson, sensi.geojson, aree_pedonali.geojson   tracciati (pendenza, sensi di marcia, aree pedonali)
  vie.json, accessibilita.json, incidenti.json, isocrone*.json, residenti_pendenza.json,
  isoviste_*.json, router_rete.json, civici.json, misura.json, fonti.json   indici, analisi e dati degli strumenti
  profili/p000.json … : i 9.993 profili altimetrici raggruppati a 100 a 100 ({id: profilo}), perché un file
  per via supererebbe il limite di file del sito. Il profilo di v00123 sta in profili/p001.json.

Se un controllo fallisce non tocca nulla: meglio il file vecchio che uno sbagliato.
"""
import argparse
import json
import shutil
import sys
from pathlib import Path

RADICE = Path(__file__).resolve().parent.parent
OUT = RADICE / "dati" / "analisi-strade"
BBOX = (13.0, 37.9, 13.6, 38.4)  # Palermo
SOGLIA_VIE = 9000  # sotto, la sorgente è rotta (oggi 9.993)
GRUPPO = 100  # profili per file
COPIA = ["rete.geojson", "sensi.geojson", "aree_pedonali.geojson", "vie.json", "accessibilita.json", "incidenti.json",
         "isocrone.json", "isocrone_rete.json", "isocrone_servizi.json", "residenti_pendenza.json",
         "isoviste_accessi.json", "isoviste_osm.json", "isoviste_segnalati.json", "router_rete.json", "civici.json",
         "misura.json", "fonti.json", "territori.json", "territori.geojson"]


def principale():
    p = argparse.ArgumentParser()
    p.add_argument("--sorgente", default=str(RADICE.parent / "analisi_strade"))
    sorg = Path(p.parse_args().sorgente) / "data"
    vie = json.loads((sorg / "vie.json").read_text())
    if len(vie) < SOGLIA_VIE:
        sys.exit(f"vie.json ha {len(vie)} vie (soglia {SOGLIA_VIE}): sorgente rotta, non scrivo niente")
    rete = json.loads((sorg / "rete.geojson").read_text())
    for f in rete["features"][:200]:
        c = f["geometry"]["coordinates"]
        x, y = (c[0][0] if f["geometry"]["type"] == "MultiLineString" else c[0])[:2]
        if not (BBOX[0] < x < BBOX[2] and BBOX[1] < y < BBOX[3]):
            sys.exit("rete fuori dai limiti di Palermo: non scrivo niente")
    gruppi = {}
    for f in sorted((sorg / "profili").glob("v*.json")):
        gruppi.setdefault(int(f.stem[1:]) // GRUPPO, {})[f.stem] = json.loads(f.read_text())
    if sum(map(len, gruppi.values())) < SOGLIA_VIE:
        sys.exit("profili mancanti: non scrivo niente")
    (OUT / "profili").mkdir(parents=True, exist_ok=True)
    for nome in COPIA:
        if (sorg / nome).exists():
            shutil.copyfile(sorg / nome, OUT / nome)
    for k, v in gruppi.items():
        (OUT / "profili" / f"p{k:03d}.json").write_text(json.dumps(v, separators=(",", ":"), ensure_ascii=False))
    print(f"{len(vie)} vie, {sum(map(len, gruppi.values()))} profili in {len(gruppi)} file")


if __name__ == "__main__":
    principale()
