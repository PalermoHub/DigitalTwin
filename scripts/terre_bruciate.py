"""Particelle catastali percorse dal fuoco a Palermo (L. 353/2000, art. 10) dal «Catasto delle terre bruciate».

Uso: python3 scripts/terre_bruciate.py [--sorgente ../catasto_terre_bruciate]

Legge dal repository locale `catasto_terre_bruciate` (PalermoHub, MIT; dati: SIF Regione Siciliana, Agenzia delle Entrate CC BY 4.0):
  dati/lavoro/G273/particelle.parquet   geometrie catastali di Palermo (EPSG:7792)
  data/comuni/G273/schede.json          per ogni particella bruciata gli incendi che la toccano; elenco incendi
  data/comuni/G273/comune.json          riepilogo del comune

Scrive in dati/terre-bruciate/:
  particelle.pmtiles    solo le particelle bruciate, strato «particelle», zoom 10–16. Per ogni particella:
                        rif = riferimento catastale, fine_edificazione / fine_destinazione = ultimo giorno del divieto di
                        edificazione (10 anni) e della destinazione d'uso non modificabile (15 anni), come AAAAMMGG;
                        anni_incendio = anni distinti di incendio; ultimo_anno = ultimo anno di incendio. Lo stato alla data di oggi lo calcola la mappa: le scadenze passano da sole.
  terre-bruciate.json   schede delle particelle e degli incendi (stesso formato della fonte) + riepilogo

Se un controllo fallisce non tocca nulla: meglio il file vecchio che uno sbagliato.
"""
import argparse
import datetime
import json
import shutil
import subprocess
import sys
from pathlib import Path

RADICE = Path(__file__).resolve().parent.parent
OUT = RADICE / "dati" / "terre-bruciate"
CODICE = "G273"  # Palermo (codice catastale)
BBOX_PALERMO = (13.0, 37.9, 13.6, 38.4)
SOGLIA_PARTICELLE = 3000  # sotto, la sorgente è rotta (oggi 5.482)
ANNI_EDIFICAZIONE, ANNI_DESTINAZIONE = 10, 15  # L. 353/2000, art. 10 c. 1


class Scartato(Exception):
    pass


def scadenza(incendio, anni):
    """Ultimo giorno del vincolo (stessa regola di js/layers/terre-bruciate-regole.js): dalla data dell'incendio, o dal 31/12 dell'annata."""
    if not incendio.get("data"):
        return datetime.date(incendio["anno"] + anni, 12, 31)
    a, m, g = map(int, incendio["data"].split("-"))
    try:
        return datetime.date(a + anni, m, g)
    except ValueError:  # 29 febbraio: come Date.UTC in JavaScript, scivola al 1 marzo
        return datetime.date(a + anni, 3, 1)


def intero(d):
    return d.year * 10000 + d.month * 100 + d.day


def proprieta(voci, incendi):
    inc = [incendi[str(v[0])] for v in voci]
    return {
        "fine_edificazione": max(intero(scadenza(i, ANNI_EDIFICAZIONE)) for i in inc),
        "fine_destinazione": max(intero(scadenza(i, ANNI_DESTINAZIONE)) for i in inc),
        "anni_incendio": len({i["anno"] for i in inc}),
        "ultimo_anno": max(i["anno"] for i in inc),
    }


def controlla(sorgente):
    comune = json.loads((sorgente / "data" / "comuni" / CODICE / "comune.json").read_text())
    if comune["codice"] != CODICE:
        raise Scartato(f"codice comune {comune['codice']}")
    x0, y0, x1, y1 = comune["bbox"]
    if not (BBOX_PALERMO[0] <= x0 and x1 <= BBOX_PALERMO[2] and BBOX_PALERMO[1] <= y0 and y1 <= BBOX_PALERMO[3]):
        raise Scartato(f"bbox fuori da Palermo: {comune['bbox']}")
    schede = json.loads((sorgente / "data" / "comuni" / CODICE / "schede.json").read_text())
    if len(schede["particelle"]) < SOGLIA_PARTICELLE:
        raise Scartato(f"solo {len(schede['particelle'])} particelle bruciate")
    mancanti = {str(v[0]) for s in schede["particelle"].values() for v in s["incendi"]} - set(schede["incendi"])
    if mancanti:
        raise Scartato(f"{len(mancanti)} incendi citati ma assenti")
    return comune, schede


def scrivi_geojsonl(sorgente, schede, destinazione):
    import duckdb
    db = duckdb.connect()
    db.execute("INSTALL spatial; LOAD spatial")
    pq = sorgente / "dati" / "lavoro" / CODICE / "particelle.parquet"
    trovate = 0
    with destinazione.open("w") as f:
        for rif, forma in db.execute(
                f"SELECT rif, ST_AsGeoJSON(ST_Transform(geom, 'EPSG:7792', 'EPSG:4326', always_xy := true)) "
                f"FROM '{pq}' WHERE tipo = 'particella' ORDER BY rif").fetchall():
            s = schede["particelle"].get(rif)
            if s is None:
                continue
            trovate += 1
            f.write(json.dumps({"type": "Feature", "properties": {"rif": rif, **proprieta(s["incendi"], schede["incendi"])},
                                "geometry": json.loads(forma)}) + "\n")
    if trovate < len(schede["particelle"]) * 0.99:
        raise Scartato(f"geometrie per {trovate} particelle su {len(schede['particelle'])}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sorgente", default=str(RADICE.parent / "catasto_terre_bruciate"))
    sorgente = Path(ap.parse_args().sorgente).resolve()
    comune, schede = controlla(sorgente)
    nuovo = OUT.with_name("terre-bruciate.nuovo")
    shutil.rmtree(nuovo, ignore_errors=True)
    nuovo.mkdir(parents=True)
    try:
        lista = nuovo / "particelle.geojsonl"
        scrivi_geojsonl(sorgente, schede, lista)
        subprocess.run(["tippecanoe", "-o", str(nuovo / "particelle.pmtiles"), "--force", "-q", "-l", "particelle", "-Z10", "-z16",
                        "--no-feature-limit", "--no-tile-size-limit", "--no-tiny-polygon-reduction", "-P", str(lista)], check=True)
        lista.unlink()
        riepilogo = {k: comune[k] for k in ("particelle", "bruciate", "ettari", "incendi")}
        riepilogo["dati_al"] = comune["generato"]
        (nuovo / "terre-bruciate.json").write_text(json.dumps(
            {"comune": riepilogo, "particelle": schede["particelle"], "incendi": schede["incendi"]}, separators=(",", ":"), ensure_ascii=False))
    except Exception:
        shutil.rmtree(nuovo, ignore_errors=True)
        raise
    OUT.mkdir(parents=True, exist_ok=True)
    for f in nuovo.iterdir():
        shutil.move(str(f), OUT / f.name)
    shutil.rmtree(nuovo)
    print(f"{len(schede['particelle'])} particelle, {len(schede['incendi'])} incendi -> {OUT}")


if __name__ == "__main__":
    try:
        main()
    except Scartato as e:
        sys.exit(f"Sorgente scartata, file invariati: {e}")
