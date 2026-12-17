"""
Attributes each flare cluster to a basin and — preferentially — to a known well
from our Excel database using exact Haversine spatial matching.

Country comes first: `country` must already be the physical country of the
detection (see processing/geolocate.py). Attribution never moves a flare
into another country.

Priority:
  1. Field match within 15 km       → real company / field name
       · on land: nearest field in the *same* country; a field across the
         border is accepted only within 3 km (shared / straddling fields)
       · offshore: nearest field of any country — the field's licensing
         country is more reliable than the nearest coastline
  2. Basin operator list            → weighted pick, restricted to operators
                                      in the detection's own country
  3. Fallback                       → "Unknown (<basin>)", confidence = 0.10
"""
import json
import pandas as pd
import numpy as np

from data.wells_database import find_wells_near
from processing.geolocate import canonical, display_country, METHOD_COAST

CROSS_BORDER_KM = 3.0

# Basin → list of known operators (weighted by relative production share)
BASIN_OPERATORS = {
    "Permian Basin": [
        ("Pioneer Natural Resources", "USA", 0.22),
        ("ConocoPhillips",            "USA", 0.18),
        ("Occidental Petroleum",      "USA", 0.16),
        ("ExxonMobil",                "USA", 0.15),
        ("Chevron",                   "USA", 0.14),
        ("Devon Energy",              "USA", 0.10),
        ("Unknown Permian Operator",  "USA", 0.05),
    ],
    "Niger Delta": [
        ("Shell Nigeria",             "Nigeria", 0.28),
        ("Chevron Nigeria",           "Nigeria", 0.22),
        ("TotalEnergies Nigeria",     "Nigeria", 0.20),
        ("Eni Nigeria",               "Nigeria", 0.18),
        ("NNPC",                      "Nigeria", 0.12),
    ],
    "West Siberia": [
        ("Gazprom",                   "Russia", 0.35),
        ("Rosneft",                   "Russia", 0.30),
        ("Lukoil",                    "Russia", 0.20),
        ("Surgutneftegas",            "Russia", 0.15),
    ],
    "Middle East": [
        ("Iraq Oil Ministry (Basra)", "Iraq",   0.45),
        ("Kuwait Oil Company",        "Kuwait", 0.35),
        ("BP Iraq",                   "Iraq",   0.20),
    ],
    "Saudi Arabia": [
        ("Saudi Aramco",              "Saudi Arabia", 1.00),
    ],
    "Marcellus": [
        ("EQT Corporation",           "USA", 0.30),
        ("Range Resources",           "USA", 0.25),
        ("Cabot Oil & Gas",           "USA", 0.25),
        ("Chesapeake Energy",         "USA", 0.20),
    ],
    "Rajasthan": [
        ("Cairn India (Vedanta)",     "India", 0.70),
        ("ONGC",                      "India", 0.30),
    ],
    "Congo Basin": [
        ("TotalEnergies DRC",         "DRC",   0.55),
        ("Perenco DRC",               "DRC",   0.45),
    ],
}


def attribute_to_basin(df: pd.DataFrame) -> pd.DataFrame:
    """
    For each flare row (country already set from its coordinates):
      1. Border-aware field match within 15 km
         → company, well_name, landmark, matched_well=True, confidence 0.80–0.95
      2. Weighted operator from the basin list, same-country operators only
         → company, matched_well=False, confidence = operator share
      3. Otherwise "Unknown (<basin>)" at confidence 0.10
    """
    if df.empty:
        return df

    rng = np.random.default_rng(99)
    df = df.copy()

    companies        = []
    well_names       = []
    landmarks        = []
    countries_out    = []   # authoritative country per row
    matched          = []
    confidences      = []
    alternatives     = []
    is_offshores     = []
    commodities      = []
    productions      = []

    for _, row in df.iterrows():
        lat = float(row.get("latitude",  0))
        lon = float(row.get("longitude", 0))
        viirs_type = int(row.get("type", 2))

        country  = str(row.get("country", "Unknown"))
        offshore = row.get("geo_method") == METHOD_COAST

        # ── Field match within 15 km, respecting borders ─────────────────
        near = find_wells_near(lat, lon, radius_km=15.0)
        well = None
        if near:
            if offshore:
                well = near[0]
            else:
                same = [w for w in near if canonical(w.get("country")) == canonical(country)]
                if same:
                    well = same[0]
                elif near[0]["dist_km"] <= CROSS_BORDER_KM:
                    well = near[0]
        if well:
            companies.append(well["company"])
            well_names.append(well["name"])
            landmarks.append(well.get("landmark", ""))
            # On land the border decides; offshore the field's licensing country does
            countries_out.append(display_country(well["country"]) if offshore else country)
            matched.append(True)
            # Confidence scales slightly with proximity: 0.95 within 5km, down to 0.80 at 15km
            conf = max(0.80, round(0.95 - (well.get("dist_km", 0) / 15.0) * 0.15, 2))
            confidences.append(conf)
            alternatives.append(json.dumps([]))
            is_offshores.append(bool(well.get("is_offshore", viirs_type == 3)) or offshore)
            commodities.append(well.get("commodity", "mixed"))
            productions.append(well.get("production_kboed"))
            continue

        # ── Basin-based fallback ──────────────────────────────────────────
        basin = row.get("basin", "Unknown")
        # Only operators that actually work in this detection's country
        ops   = [o for o in BASIN_OPERATORS.get(basin, []) if canonical(o[1]) == canonical(country)]
        if ops:
            names    = [o[0] for o in ops]
            weights  = [o[2] for o in ops]
            total    = sum(weights)
            norm_w   = [w / total for w in weights]

            # Deterministic choice (seed 99 ensures reproducibility)
            chosen_idx = int(rng.choice(len(names), p=norm_w))
            chosen     = names[chosen_idx]
            confidence = round(norm_w[chosen_idx], 3)
            chosen_country = country

            # Top-2 alternatives (excluding chosen)
            ranked = sorted(
                [(names[i], round(norm_w[i], 3)) for i in range(len(names)) if i != chosen_idx],
                key=lambda x: -x[1],
            )[:2]
            alts = [{"operator": n, "confidence": c} for n, c in ranked]
        else:
            chosen         = f"Unknown ({basin})"
            confidence     = 0.10
            alts           = []
            chosen_country = country

        companies.append(chosen)
        well_names.append("")
        landmarks.append("")
        countries_out.append(chosen_country)
        matched.append(False)
        confidences.append(confidence)
        alternatives.append(json.dumps(alts))
        is_offshores.append(viirs_type == 3 or offshore)
        commodities.append("mixed")
        productions.append(None)

    df["company"]           = companies
    df["well_name"]         = well_names
    df["landmark"]          = landmarks
    df["country"]           = countries_out   # overwrite bounding-box tag with authoritative country
    df["matched_well"]      = matched
    df["attr_confidence"]   = confidences
    df["attr_alternatives"] = alternatives
    df["is_offshore"]       = is_offshores
    df["commodity"]         = commodities
    df["production_kboed"]  = productions
    return df
