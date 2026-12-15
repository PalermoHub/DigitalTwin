"""Zone UPL (con circoscrizione e quartiere) lette dai confini in PMTiles.

Le geometrie sono quelle disegnate in mappa: si leggono dal livello `upl` del PMTiles, allo zoom massimo,
e i pezzi che ogni tile ritaglia per la stessa UPL si uniscono. La chiave «Circoscrizione|Quartiere|UPL»
e' la stessa di js/core/gerarchia.js (generato da scripts/build_gerarchia.py).
Richiede: pip install pmtiles mapbox-vector-tile geopandas
"""
import gzip
import math
from pathlib import Path

import geopandas as gpd
import mapbox_vector_tile as mvt
from pmtiles.reader import MmapSource, Reader
from shapely.geometry import shape
from shapely.ops import transform, unary_union

CAMPI = ("Circoscrizione", "Quartiere", "UPL")
EXT = 4096
# area di Palermo (ovest, sud, est, nord): da qui si ricavano i tile da leggere
BBOX = (13.15, 37.95, 13.55, 38.35)


def _tessera(lon, lat, z):
    n = 2 ** z
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)


def _lonlat(z, x, y):
    n = 2 ** z

    def f(px, py, pz=None):
        lon = (x + px / EXT) / n * 360 - 180
        lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + py / EXT) / n))))
        return lon, lat

    return f


def carica_zone(pmtiles: Path) -> gpd.GeoDataFrame:
    """Una riga per UPL: chiave, circ, quart, upl, geometry (EPSG:4326)."""
    pezzi, nomi = {}, {}
    with open(pmtiles, "rb") as f:
        lettore = Reader(MmapSource(f))
        z = lettore.header()["max_zoom"]
        x0, y1 = _tessera(BBOX[0], BBOX[1], z)
        x1, y0 = _tessera(BBOX[2], BBOX[3], z)
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                dati = lettore.get(z, x, y)
                if not dati:
                    continue
                if dati[:2] == b"\x1f\x8b":
                    dati = gzip.decompress(dati)
                tile = mvt.decode(dati, default_options={"y_coord_down": True})
                a_lonlat = _lonlat(z, x, y)
                for ft in tile.get("upl", {}).get("features", []):
                    n = tuple(str(ft["properties"][c]) for c in CAMPI)
                    chiave = "|".join(n)
                    nomi[chiave] = n
                    pezzi.setdefault(chiave, []).append(transform(a_lonlat, shape(ft["geometry"])).buffer(0))
    righe = [
        {"chiave": k, "circ": nomi[k][0], "quart": nomi[k][1], "upl": nomi[k][2], "geometry": unary_union(g)}
        for k, g in sorted(pezzi.items())
    ]
    return gpd.GeoDataFrame(righe, geometry="geometry", crs="EPSG:4326")
