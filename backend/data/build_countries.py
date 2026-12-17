"""
Builds data/countries.json.gz — compact country borders used to put every
satellite detection in the country it physically sits in.

Source: Natural Earth 1:10m Admin-0 Countries (public domain)
  https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson

Usage:
  python data/build_countries.py path/to/ne_10m_admin_0_countries.geojson

Output format (gzip JSON):
  [{"name": "Iraq", "iso3": "IRQ", "polys": [[ring, ring, ...], ...]}, ...]
  where ring = [lon0, lat0, lon1, lat1, ...] rounded to 4 decimals (~11 m).
"""
import gzip
import json
import os
import sys

OUT = os.path.join(os.path.dirname(__file__), "countries.json.gz")

# Natural Earth ADMIN names → names this app displays
DISPLAY = {
    "United States of America": "USA",
    "Democratic Republic of the Congo": "DRC",
    "United Republic of Tanzania": "Tanzania",
    "Republic of Serbia": "Serbia",
    "The Bahamas": "Bahamas",
    "Turkey": "Türkiye",
    "eSwatini": "Eswatini",
}

# Indeterminate areas that still have a real coastline
KEEP_COAST = {"Palestine", "Western Sahara", "Antarctica"}


def flat_ring(ring):
    out = []
    prev = None
    for lon, lat in ring:
        pt = (round(lon, 4), round(lat, 4))
        if pt != prev:
            out.extend(pt)
            prev = pt
    return out


def main(src):
    with open(src, encoding="utf-8") as f:
        fc = json.load(f)

    countries = []
    for feat in fc["features"]:
        p = feat["properties"]
        g = feat["geometry"]
        if not g:
            continue
        admin = p.get("ADMIN") or p.get("NAME")
        kind = p.get("TYPE", "")
        # Overseas dependencies and leases report under their sovereign state
        # (e.g. Ashmore and Cartier Islands → Australia, Puerto Rico → USA).
        if kind in ("Dependency", "Lease"):
            admin = p.get("SOVEREIGNT") or admin
        name = DISPLAY.get(admin, admin)
        # Contested reefs / no-man's-land must not "win" offshore detections
        # (e.g. Spratly Islands next to Sabah and Sarawak fields).
        coast = not (kind == "Indeterminate" and admin not in KEEP_COAST)
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        rings = [[flat_ring(r) for r in poly] for poly in polys]
        countries.append({"name": name, "iso3": p.get("ADM0_A3"), "coast": coast, "polys": rings})

    with gzip.open(OUT, "wt", encoding="utf-8") as f:
        json.dump(countries, f, separators=(",", ":"), ensure_ascii=False)
    print(f"Wrote {len(countries)} countries -> {OUT} ({os.path.getsize(OUT) / 1e6:.1f} MB)")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
