"""
Puts every satellite detection in the country it physically sits in.

Before this module, a detection's country came from whichever FIRMS search
box it was fetched through. Those boxes overlap borders (the "Saudi Arabia"
box also covers Kuwait, Qatar, Bahrain and the UAE; "Iraq/Kuwait" overlaps
Iran's Khuzestan box), so flares were routinely labelled with a neighbouring
country, and detections inside two boxes were fetched twice.

Method
  1. Point-in-polygon against Natural Earth 1:10m country borders
     (even-odd ray casting, vectorised with numpy, bbox pre-filtered).
  2. Offshore detections (not inside any land polygon) are assigned to the
     nearest coastline within 400 km — a close stand-in for maritime
     boundaries, which are largely median lines between coasts.
  3. The basin label is re-chosen from the FIRMS regions that contain the
     point *and* list that country; otherwise the country name is used.

Only numpy + scipy (already dependencies) are needed.
"""
from __future__ import annotations

import gzip
import json
import math
import os
import unicodedata
from functools import lru_cache

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree

_FILE = os.path.join(os.path.dirname(__file__), "..", "data", "countries.json.gz")
_EARTH_KM = 6371.0
OFFSHORE_MAX_KM = 400.0

METHOD_POLYGON = "Country border (Natural Earth 1:10m)"
METHOD_COAST = "Nearest coastline (offshore)"
METHOD_BOX = "FIRMS search region (fallback)"

# ── Country-name normalisation (GEM GOGET, Natural Earth and UI all differ) ──
_ALIASES = {
    "united states": "usa", "united states of america": "usa", "us": "usa", "u.s.": "usa",
    "democratic republic of the congo": "drc", "dem. rep. congo": "drc", "congo, dem. rep.": "drc",
    "congo (kinshasa)": "drc", "republic of the congo": "congo", "congo (brazzaville)": "congo",
    "russian federation": "russia", "turkiye": "turkiye", "turkey": "turkiye",
    "cote d'ivoire": "ivory coast", "uae": "united arab emirates", "uk": "united kingdom",
    "great britain": "united kingdom", "korea, republic of": "south korea",
    "united republic of tanzania": "tanzania", "eq. guinea": "equatorial guinea",
}


def canonical(name) -> str:
    if not name:
        return ""
    s = unicodedata.normalize("NFKD", str(name)).encode("ascii", "ignore").decode().strip().lower()
    return _ALIASES.get(s, s)


_DISPLAY = {"usa": "USA", "drc": "DRC"}


def display_country(name) -> str:
    """One spelling per country across GEM, Natural Earth and the UI."""
    return _DISPLAY.get(canonical(name), name)


def region_countries(label: str) -> set[str]:
    """'Iraq/Kuwait' → {'iraq', 'kuwait'}; 'UAE/Qatar' → {'united arab emirates', 'qatar'}."""
    return {canonical(p) for p in str(label).split("/") if p.strip()}


# ── Border index (lazy-loaded once) ──────────────────────────────────────────
class _Borders:
    def __init__(self):
        with gzip.open(_FILE, "rt", encoding="utf-8") as f:
            raw = json.load(f)
        self.names: list[str] = []
        # Flat list of polygons: (country_idx, bbox, [rings as (N,2) arrays])
        self.polys: list[tuple[int, tuple, list[np.ndarray]]] = []
        vx, vc = [], []
        for ci, c in enumerate(raw):
            self.names.append(c["name"])
            for poly in c["polys"]:
                rings = [np.asarray(r, dtype=np.float64).reshape(-1, 2) for r in poly if len(r) >= 6]
                if not rings:
                    continue
                outer = rings[0]
                bbox = (outer[:, 0].min(), outer[:, 1].min(), outer[:, 0].max(), outer[:, 1].max())
                self.polys.append((ci, bbox, rings))
                # Coastline/border vertices for the offshore nearest-coast lookup
                if c.get("coast", True):
                    vx.append(outer[::2])
                    vc.append(np.full(len(outer[::2]), ci, dtype=np.int32))
        pts = np.vstack(vx)
        self.vertex_country = np.concatenate(vc)
        self.tree = cKDTree(_to_xyz(pts[:, 1], pts[:, 0]))

    def locate(self, lats: np.ndarray, lons: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        """Returns (country_idx, method) arrays; -1 where nothing within range."""
        n = len(lats)
        result = np.full(n, -1, dtype=np.int32)
        for ci, (x0, y0, x1, y1), rings in self.polys:
            cand = np.where((result < 0) & (lons >= x0) & (lons <= x1) & (lats >= y0) & (lats <= y1))[0]
            if cand.size == 0:
                continue
            inside = _inside(lons[cand], lats[cand], rings)
            result[cand[inside]] = ci

        method = np.where(result >= 0, 1, 0)
        missing = np.where(result < 0)[0]
        if missing.size:
            chord = 2 * _EARTH_KM * math.sin(OFFSHORE_MAX_KM / (2 * _EARTH_KM))
            dist, idx = self.tree.query(_to_xyz(lats[missing], lons[missing]), distance_upper_bound=chord)
            ok = np.isfinite(dist)
            result[missing[ok]] = self.vertex_country[idx[ok]]
            method[missing[ok]] = 2
        return result, method


def _to_xyz(lat_deg, lon_deg):
    la, lo = np.radians(lat_deg), np.radians(lon_deg)
    return np.column_stack([_EARTH_KM * np.cos(la) * np.cos(lo),
                            _EARTH_KM * np.cos(la) * np.sin(lo),
                            _EARTH_KM * np.sin(la)])


def _inside(px: np.ndarray, py: np.ndarray, rings: list[np.ndarray]) -> np.ndarray:
    """Even-odd rule over all rings (outer + holes), chunked to bound memory."""
    out = np.zeros(px.size, dtype=bool)
    for ring in rings:
        x1, y1 = ring[:, 0], ring[:, 1]
        x2, y2 = np.roll(x1, -1), np.roll(y1, -1)
        rx0, ry0, rx1, ry1 = x1.min(), y1.min(), x1.max(), y1.max()
        sel = np.where((px >= rx0) & (px <= rx1) & (py >= ry0) & (py <= ry1))[0]
        if sel.size == 0:
            continue
        step = max(1, int(1_500_000 // max(1, ring.shape[0])))
        for s in range(0, sel.size, step):
            idx = sel[s:s + step]
            qx = px[idx][:, None]
            qy = py[idx][:, None]
            straddle = (y1 > qy) != (y2 > qy)
            with np.errstate(divide="ignore", invalid="ignore"):
                xint = x1 + (qy - y1) * (x2 - x1) / (y2 - y1)
            crossings = np.count_nonzero(straddle & (qx < xint), axis=1)
            out[idx] ^= (crossings % 2).astype(bool)
    return out


@lru_cache(maxsize=1)
def _borders() -> _Borders:
    return _Borders()


# ── Public API ───────────────────────────────────────────────────────────────
def locate_points(lats, lons) -> tuple[list[str | None], list[str]]:
    """Country display name + method for each (lat, lon)."""
    b = _borders()
    idx, method = b.locate(np.asarray(lats, dtype=np.float64), np.asarray(lons, dtype=np.float64))
    names = [b.names[i] if i >= 0 else None for i in idx]
    methods = [METHOD_POLYGON if m == 1 else METHOD_COAST if m == 2 else METHOD_BOX for m in method]
    return names, methods


def _best_basin(lat: float, lon: float, country: str, regions) -> str:
    """Smallest FIRMS region containing the point that lists this country; else the country."""
    want = canonical(country)
    best, best_area = None, float("inf")
    for west, south, east, north, label, ctry in regions:
        if west <= lon <= east and south <= lat <= north and want in region_countries(ctry):
            area = (east - west) * (north - south)
            if area < best_area:
                best, best_area = label, area
    return best or country


def assign_countries(df: pd.DataFrame, regions) -> pd.DataFrame:
    """
    Overwrite the search-box `country` with the physical country, record the
    method, and re-pick the basin label so it agrees with the country.
    Keeps the original box tags as `region_country` / `region_basin`.
    """
    if df.empty:
        return df
    df = df.copy()
    df["region_country"] = df.get("country")
    df["region_basin"] = df.get("basin")
    names, methods = locate_points(df["latitude"].values, df["longitude"].values)
    fallback = df["country"].astype(str).values
    df["country"] = [n if n else fb for n, fb in zip(names, fallback)]
    df["geo_method"] = methods
    df["basin"] = [
        _best_basin(la, lo, c, regions) if m != METHOD_BOX else b
        for la, lo, c, m, b in zip(df["latitude"], df["longitude"], df["country"], df["geo_method"], df["basin"])
    ]
    return df


def drop_region_duplicates(df: pd.DataFrame) -> pd.DataFrame:
    """The same VIIRS pixel is returned once per overlapping search box — keep one."""
    keys = [c for c in ("latitude", "longitude", "acq_date", "acq_time", "satellite") if c in df.columns]
    if len(keys) < 3:
        return df
    return df.drop_duplicates(subset=keys).reset_index(drop=True)
