"""Statistiche precalcolate per circoscrizione, quartiere e UPL (modalita' «Analizza il territorio»).

Ogni strato si aggrega a livello UPL e poi si somma verso l'alto: quartieri e circoscrizioni tornano
con le UPL per costruzione. Uscita: dati/territorio/zone-statistiche.json e dati/territorio/zone-punti.json (id di punti, linee e poligoni per UPL).
Uso: python3 scripts/zone_statistiche.py [--confini percorso.pmtiles] [--out percorso.json] [--out-punti percorso.json]
"""
import json
from pathlib import Path

import geopandas as gpd
import pandas as pd
from shapely.geometry import Point

ROOT = Path(__file__).resolve().parents[1]
DATI = ROOT / "dati"

# Strati a punti: id dello strato (come in js/layers/*.js) -> file e, se serve, il campo che li distingue.
STRATI_PUNTUALI = {
    "scuole": {"file": "scuole/scuole.geojson", "campo_tipo": "tipo"},
    "monumenti": {"file": "monumenti/monumenti.geojson"},
    "fontanelle": {"file": "fontanelle/fontanelle.geojson"},
    "colonnine": {"file": "colonnine/colonnine.geojson"},
    "alberi": {"file": "alberi_monumentali/alberi.geojson"},
    "pronto-soccorso": {"file": "salute/pronto-soccorso.geojson"},
}


def assegna_punti(punti: gpd.GeoDataFrame, zone: gpd.GeoDataFrame) -> pd.Series:
    """Chiave UPL di ogni punto (stesso indice di `punti`); NaN se cade fuori da tutte le zone."""
    if punti.crs != zone.crs:
        punti = punti.to_crs(zone.crs)
    unite = gpd.sjoin(punti[["geometry"]], zone[["chiave", "geometry"]], how="left", predicate="within")
    unite = unite[~unite.index.duplicated(keep="first")]  # un punto sul bordo va a una zona sola
    return unite["chiave"].reindex(punti.index)


def _testo_id(valore, campo):
    if pd.isna(valore):
        raise ValueError(f"Elemento senza {campo!r}")
    if isinstance(valore, float) and valore.is_integer():
        return str(int(valore))
    return str(valore)


def _id_riga(elementi: gpd.GeoDataFrame, indice, cfg: dict) -> str:
    campi = cfg.get("campi_id") or [cfg.get("campo_id", "id")]
    for campo in campi:
        valore = elementi.at[indice, campo]
        if not pd.isna(valore):
            return _testo_id(valore, campo)
    raise ValueError(f"Elemento senza id {campi!r} nella riga {indice}")


def _assegna_elementi(elementi: gpd.GeoDataFrame, zone: gpd.GeoDataFrame, modo: str) -> pd.DataFrame:
    if elementi.crs != zone.crs:
        elementi = elementi.to_crs(zone.crs)
    if modo == "within":
        unite = gpd.sjoin(elementi[["geometry"]], zone[["chiave", "geometry"]], how="left", predicate="within")
        return unite[~unite.index.duplicated(keep="first")]
    return gpd.sjoin(elementi[["geometry"]], zone[["chiave", "geometry"]], how="inner", predicate="intersects")


def elementi_per_upl(elementi: gpd.GeoDataFrame, zone: gpd.GeoDataFrame, cfg: dict) -> dict[str, list[str]]:
    """Id degli elementi per UPL (indice della UPL in `zone`, come stringa), senza duplicati dentro la stessa UPL.

    I punti usano `within` (un punto sta in una sola UPL); linee e poligoni usano `intersects` (compaiono in ogni UPL toccata)."""
    modo = cfg.get("modo", "within")
    if cfg.get("prefisso_id"):
        elementi = elementi.reset_index(drop=True)
        valori = [f"{cfg['prefisso_id']}{i}" for i in range(len(elementi))]
        chiavi = assegna_punti(elementi, zone) if modo == "within" else None
        if modo != "within":
            unite = _assegna_elementi(elementi, zone, modo)
            indici = {chiave: str(i) for i, chiave in enumerate(zone["chiave"])}
            uscita: dict[str, list[str]] = {}
            visti: dict[str, set[str]] = {}
            for indice, chiave in unite.set_index(unite.index)["chiave"].items():
                if pd.isna(chiave):
                    continue
                ident = valori[indice]
                gruppo = visti.setdefault(indici[chiave], set())
                if ident not in gruppo:
                    gruppo.add(ident)
                    uscita.setdefault(indici[chiave], []).append(ident)
            return uscita
        valori_serie = pd.Series(valori, index=elementi.index)
        uscita = {}
        indici = {chiave: str(i) for i, chiave in enumerate(zone["chiave"])}
        for indice, chiave in chiavi.items():
            if pd.isna(chiave):
                continue
            uscita.setdefault(indici[chiave], []).append(valori_serie.at[indice])
        return uscita
    unite = _assegna_elementi(elementi, zone, modo)
    indici = {chiave: str(i) for i, chiave in enumerate(zone["chiave"])}
    uscita = {}
    visti = {}
    for indice, chiave in unite["chiave"].items():
        if pd.isna(chiave):
            continue
        ident = _id_riga(elementi, indice, cfg)
        gruppo = visti.setdefault(indici[chiave], set())
        if ident not in gruppo:
            gruppo.add(ident)
            uscita.setdefault(indici[chiave], []).append(ident)
    return uscita


def punti_per_upl(punti: gpd.GeoDataFrame, zone: gpd.GeoDataFrame, campo_id: str = "id") -> dict[str, list[str]]:
    """Id dei punti per UPL (indice della UPL in `zone`, come stringa); i punti fuori da tutte le UPL non compaiono."""
    return elementi_per_upl(punti, zone, {"campo_id": campo_id, "modo": "within"})


def _leggi_elementi(cfg: dict, dati: Path) -> gpd.GeoDataFrame:
    if cfg.get("formato") == "luoghi_osm":
        grezzo = json.loads((dati / cfg["file"]).read_text(encoding="utf-8"))
        righe = []
        for k, punti in (grezzo.get("bisogni") or {}).items():
            for i, punto in enumerate(punti):
                righe.append({"id": f"osm-{k}-{i}", "geometry": Point(punto[0], punto[1])})
        return gpd.GeoDataFrame(righe, geometry="geometry", crs="EPSG:4326")
    if cfg.get("glob"):
        pezzi = [gpd.read_file(p) for p in sorted(dati.glob(cfg["glob"]))]
        elementi = gpd.GeoDataFrame(pd.concat(pezzi, ignore_index=True), geometry="geometry", crs=pezzi[0].crs)
    else:
        elementi = gpd.read_file(dati / cfg["file"])
    if cfg.get("campi_composti") and cfg.get("separatore"):
        colonne = [elementi[c].astype("string").fillna("") for c in cfg["campi_composti"]]
        elementi["_zona_id"] = colonne[0].str.cat(colonne[1:], sep=cfg["separatore"])
    return elementi


# Strati con id precalcolati per il filtro di zona (zone-punti.json): punti (`within`) e, per esteso,
# linee e poligoni di strati locali (`intersects`). Gli id sono quelli delle proprietà della sorgente
# (campo_id) oppure sintetici (prefisso_id), come li legge js/core/filtro-zona-punti.js.
STRATI_FILTRO = {
    **{k: {"file": v["file"], "campo_id": "id", "modo": "within"} for k, v in STRATI_PUNTUALI.items()},
    "seggi": {"file": "scuole/seggi.geojson", "campo_id": "id", "modo": "within"},
    "distributori": {"file": "distributori/distributori.geojson", "campo_id": "id", "modo": "within"},
    "uffici": {"file": "uffici/sedi.geojson", "campo_id": "id", "modo": "within"},
    "opere": {"file": "opere/opere.geojson", "campo_id": "cup", "modo": "within"},
    "pnrr": {"file": "pnrr/pnrr.geojson", "campo_id": "cup", "modo": "within"},
    "luoghi-osm": {"file": "camminabilita/luoghi_osm.json", "formato": "luoghi_osm", "modo": "within"},
    "protezione-civile": {"file": "protezione-civile/aree.geojson", "campo_id": "id", "modo": "intersects"},
    "trasporto-fermate": {"file": "trasporto/fermate.geojson", "campo_id": "id", "modo": "within"},
    "trasporto-stazioni": {"file": "trasporto/ferrovia-fermate.geojson", "campo_id": "id", "modo": "within"},
    "trasporto-linee": {"file": "trasporto/linee.geojson", "campo_id": "id", "modo": "intersects"},
    "trasporto-ferrovia-linee": {"file": "trasporto/ferrovia-linee.geojson", "campo_id": "id", "modo": "intersects"},
    "peba": {"file": "peba/peba.geojson", "campo_id": "codice", "modo": "intersects"},
    "piano-triennale": {"file": "piano-triennale/interventi.geojson", "campo_id": "cod", "modo": "intersects"},
    "mef-immobili": {"file": "mef-immobili/mef_immobili.geojson", "campi_id": ["id_poligono", "id_bene"], "modo": "intersects"},
    "strade-rete": {"file": "analisi-strade/rete.geojson", "campo_id": "id", "modo": "intersects"},
    "strade-sensi": {"file": "analisi-strade/sensi.geojson", "prefisso_id": "s", "modo": "intersects"},
    "strade-pedonali": {"file": "analisi-strade/aree_pedonali.geojson", "campo_id": "id", "modo": "intersects"},
    "incendi": {"glob": "incedi/incendi_*.geojson", "campi_composti": ["anno", "id"], "separatore": "-", "campo_id": "_zona_id", "modo": "intersects"},
    "sicurezza-archi": {"file": "mobilita/sicurezza/archi.geojson", "campo_id": "arco_id", "modo": "intersects"},
    "sicurezza-hotspot": {"file": "mobilita/sicurezza/hotspot.geojson", "campo_id": "cell_id", "modo": "intersects"},
    "sicurezza-incidenti": {"file": "mobilita/sicurezza/incidenti.geojson", "campi_composti": ["arco_id", "anno", "Luogo"], "separatore": "|", "campo_id": "_zona_id", "modo": "within"},
}


def costruisci_punti(zone: gpd.GeoDataFrame, dati: Path = DATI) -> dict:
    """Id degli elementi di ogni strato per UPL: {'versione':1, 'upl':[chiave…], 'strati':{strato:{indice: [id…]}}}."""
    strati = {}
    for id_strato, cfg in STRATI_FILTRO.items():
        elementi = _leggi_elementi(cfg, dati)
        strati[id_strato] = elementi_per_upl(elementi, zone, cfg)
    return {"versione": 1, "upl": list(zone["chiave"]), "strati": strati}


def statistiche_punti(punti: gpd.GeoDataFrame, zone: gpd.GeoDataFrame, campo_tipo: str | None = None) -> dict[str, dict]:
    """Per ogni UPL (anche quelle vuote): {n} oppure {n, tipi:{tipo:n}} se c'e' `campo_tipo`."""
    chiavi = assegna_punti(punti, zone)
    risultato = {k: ({"n": 0, "tipi": {}} if campo_tipo else {"n": 0}) for k in zone["chiave"]}
    for indice, chiave in chiavi.items():
        if pd.isna(chiave):
            continue
        voce = risultato[chiave]
        voce["n"] += 1
        if campo_tipo:
            tipo = punti.at[indice, campo_tipo]
            tipo = "n.d." if pd.isna(tipo) else str(tipo)
            voce["tipi"][tipo] = voce["tipi"].get(tipo, 0) + 1
    return risultato


def _somma(a, b):
    """Somma ricorsiva di numeri e dizionari; una chiave assente vale zero."""
    if isinstance(a, dict) or isinstance(b, dict):
        a, b = a if isinstance(a, dict) else {}, b if isinstance(b, dict) else {}
        return {k: _somma(a.get(k, 0), b.get(k, 0)) for k in sorted(set(a) | set(b))}
    return a + b


def somma_su(upl: dict[str, dict], quartieri: dict[str, str] | None = None) -> dict[str, dict]:
    """Da {chiave UPL: misure} a {'circ':…, 'quart':…, 'upl':…} sommando numeri e sotto-dizionari.

    `quartieri` riporta la chiave «Circ|Quartiere» ricavata da una UPL a quella canonica di GERARCHIA
    (un quartiere puo' attraversare due circoscrizioni: vedi `quartieri_canonici`)."""
    uscita = {"circ": {}, "quart": {}, "upl": dict(upl)}
    for chiave, misure in upl.items():
        parti = chiave.split("|")
        for livello, k in (("circ", parti[0]), ("quart", (quartieri or {}).get("|".join(parti[:2]), "|".join(parti[:2])))):
            gia = uscita[livello].get(k)
            uscita[livello][k] = misure if gia is None else _somma(gia, misure)
    return uscita


def statistiche_edifici(gpkg: Path, zone: gpd.GeoDataFrame) -> dict[str, dict]:
    """Edifici per UPL: {n, area_mq, volume_mc, usi:{occupancy:n}}. Ogni edificio va alla zona del suo punto interno."""
    edifici = gpd.read_file(gpkg, layer="edificato", engine="pyogrio")
    punti = gpd.GeoDataFrame(
        edifici[["occupancy", "area_mq", "volume_mc"]],
        geometry=edifici.geometry.representative_point(), crs=edifici.crs,
    )  # punto interno: sta sempre dentro l'edificio, anche se concavo, e non da' avvisi sul CRS geografico
    punti["zona"] = assegna_punti(punti, zone)
    risultato = {k: {"n": 0, "area_mq": 0.0, "volume_mc": 0.0, "usi": {}} for k in zone["chiave"]}
    for zona, gruppo in punti.dropna(subset=["zona"]).groupby("zona"):
        voce = risultato[zona]
        voce["n"] = int(len(gruppo))
        voce["area_mq"] = round(float(gruppo["area_mq"].fillna(0).sum()), 1)
        voce["volume_mc"] = round(float(gruppo["volume_mc"].fillna(0).sum()), 1)
        voce["usi"] = {str(u): int(c) for u, c in gruppo["occupancy"].fillna("n.d.").value_counts().sort_index().items()}
    return risultato


def quartieri_canonici(quartieri_gerarchia: list[str], chiavi_upl: list[str]) -> dict[str, str]:
    """Chiavi «Circ|Quartiere» delle UPL che GERARCHIA non conosce -> la chiave del quartiere con lo stesso nome.

    Succede per «Oreto- Stazione»: il quartiere e' in III, ma una sua UPL cade in II."""
    per_nome = {k.split("|", 1)[1]: k for k in quartieri_gerarchia}
    mappa = {}
    for chiave in chiavi_upl:
        circ_quart = "|".join(chiave.split("|")[:2])
        if circ_quart not in quartieri_gerarchia and circ_quart.split("|", 1)[1] in per_nome:
            mappa[circ_quart] = per_nome[circ_quart.split("|", 1)[1]]
    return mappa


def popolazione_per_zona(classifica: dict, trend: dict, chiavi: dict[str, list[str]]) -> tuple[dict[str, dict], list[str]]:
    """Residenti e stranieri 2021/2023 (classifica.json) e residenti 2011 (trend_livelli.json) per zona.

    Si abbina per nome (l'ultima parte della chiave; la circoscrizione per numero romano).
    Restituisce ({'circ':{chiave:misure}, 'quart':…, 'upl':…}, elenco «livello:chiave» non abbinate)."""
    livelli = {"circ": ("circoscrizioni", "circoscrizione"), "quart": ("quartieri", "quartiere"), "upl": ("upl", "upl")}
    uscita, mancanti = {}, []
    for livello, (nome_classifica, nome_trend) in livelli.items():
        r21 = {r[0]: r for r in classifica["2021"][nome_classifica]}
        r23 = {r[0]: r for r in classifica["2023"][nome_classifica]}
        p11 = {r["nome"]: r["p11"] for r in trend[nome_trend]}
        uscita[livello] = {}
        for chiave in chiavi[livello]:
            nome = chiave.split("|")[-1]
            if nome not in r21 or nome not in r23 or nome not in p11:
                mancanti.append(f"{livello}:{chiave}")
                continue
            uscita[livello][chiave] = {"res21": r21[nome][1], "str21": r21[nome][2], "res23": r23[nome][1], "str23": r23[nome][2], "p11": p11[nome]}
    return uscita, mancanti


CONFINI = Path("/home/coseerobe/GitHub-Clone/coseerobe/palermo_popolazione/data/confini_amministrativi.pmtiles")
USCITA = DATI / "territorio" / "zone-statistiche.json"
USCITA_PUNTI = DATI / "territorio" / "zone-punti.json"


def _chiavi_gerarchia() -> dict[str, list[str]]:
    """Chiavi di zona di js/core/gerarchia.js: sono quelle che il browser usa per scendere di livello."""
    import json
    import re

    testo = (ROOT / "js/core/gerarchia.js").read_text(encoding="utf-8")
    uscita = {}
    for livello in ("circ", "quart", "upl"):
        blocco = testo.split(f" {livello}: {{", 1)[1].split("\n }", 1)[0]
        uscita[livello] = [json.loads('"' + m + '"') for m in re.findall(r'^\s*"((?:[^"\\]|\\.)*)": \[', blocco, re.M)]
    return uscita


def costruisci(zone: gpd.GeoDataFrame, dati: Path = DATI) -> dict:
    """Mette insieme tutti gli strati: {'versione':1, 'zone':{livello:{chiave:{strato:misure}}}}."""
    import json

    chiavi = _chiavi_gerarchia()
    canonici = quartieri_canonici(chiavi["quart"], list(zone["chiave"]))
    strati = {}
    for id_strato, cfg in STRATI_PUNTUALI.items():
        punti = gpd.read_file(dati / cfg["file"])
        strati[id_strato] = statistiche_punti(punti, zone, cfg.get("campo_tipo"))
    strati["edifici"] = statistiche_edifici(dati / "edifici/edificato.gpkg", zone)

    risultato = {livello: {k: {} for k in chiavi[livello]} for livello in chiavi}
    for id_strato, per_upl in strati.items():
        somme = somma_su(per_upl, canonici)
        for livello in risultato:
            for chiave, misure in somme[livello].items():
                risultato[livello][chiave][id_strato] = misure
    classifica = json.loads((dati / "popolazione/classifica.json").read_text(encoding="utf-8"))
    trend = json.loads((dati / "trend/trend_livelli.json").read_text(encoding="utf-8"))
    popolazione, mancanti = popolazione_per_zona(classifica, trend, chiavi)
    if mancanti:
        raise SystemExit(f"Zone senza dati di popolazione: {mancanti}")
    for livello, per_zona in popolazione.items():
        for chiave, misure in per_zona.items():
            risultato[livello][chiave]["popolazione"] = misure
    # totale di Palermo: la vista iniziale (nessuna zona scelta) mostra la somma delle circoscrizioni
    citta = {}
    for misure in risultato["circ"].values():
        citta = _somma(citta, misure)
    return {"versione": 1, "zone": {"citta": citta, **risultato}}


def main(argv: list[str] | None = None) -> int:
    import argparse
    import json

    from zone_confini import carica_zone

    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--confini", type=Path, default=CONFINI)
    ap.add_argument("--out", type=Path, default=USCITA)
    ap.add_argument("--out-punti", type=Path, default=USCITA_PUNTI)
    args = ap.parse_args(argv)
    zone = carica_zone(args.confini)
    dati = costruisci(zone)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(dati, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{args.out}: {args.out.stat().st_size // 1024} KB, " + ", ".join(f"{k}={len(v)}" for k, v in dati["zone"].items()))
    punti = costruisci_punti(zone)
    args.out_punti.parent.mkdir(parents=True, exist_ok=True)
    args.out_punti.write_text(json.dumps(punti, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{args.out_punti}: {args.out_punti.stat().st_size // 1024} KB, " + ", ".join(f"{k}={sum(len(v) for v in d.values())}" for k, d in punti["strati"].items()))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
