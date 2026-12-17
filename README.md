# 🔥 PYRA — Orbital Emissions Observatory

> Near-real-time global monitoring of carbon emissions from oil & gas flaring using NASA VIIRS satellite data, AI-powered analysis, World Bank baselines, and 7,110+ verified global extraction fields & offshore platforms.

🌐 **[Live Dashboard](https://Yashank11.github.io/Petro_1201/)** &nbsp;|&nbsp; 📡 **[Backend API](https://petro-backend.onrender.com/docs)** &nbsp;|&nbsp; 📂 **[Repository](https://github.com/Yashank11/Petro_1201)**


---

## 🌌 The Observatory Interface

The frontend is a custom React + Vite app laid out as an **orbital console**. Every region owns its own grid cell, so panels never overlap the globe or each other, from 4K monitors down to 1366×768 laptops and phones.

```
┌──────────────────────────── header: brand · oil ticker · window · focus · UTC ───────────────────┐
│ rail │  instrument strip: sites · CO₂e · anomalies · countries · gas value (live sparklines)  │ d │
│      ├──────────────────────────────────────────────────────────────────────────────────────┤ o │
│ Intel│                                                                                      │ s │
│ Emit │                     GLOBE STAGE — Mapbox 3D globe, auto-orbit,                       │ s │
│ Alert│                     reticle optics, scan sweep, HUD legend,                          │ i │
│ Hist │                     live cursor lat/lon, Plume · Orbit · Recenter                    │ e │
│ Ctrl ├──────────────────────────────────────────────────────────────────────────────────────┤ r │
│ AI   │  orbital timeline: day-by-day VIIRS passes with play-through                         │   │
└──────┴──────────────────────────────────────────────────────────────────────────────────────┴───┘
```

- **Cinematic intro.** A rotating dotted planet, rendered on canvas, with flickering flare hotspots, an orbiting satellite and rising embers. Live headline numbers count up as soon as the backend answers. It also covers Render's cold start.
- **Globe stage.** The globe is sized to fit its stage and slowly orbits until you touch it. A HUD shows the focus region, an FRP legend, live cursor coordinates and Plume / Orbit / Recenter controls.
- **Instrument strip.** Five live readouts with deltas and sparklines. Click one to open the matching dossier.
- **Rail + dossier.** Intel (trend + KPI cards), Emitters, Alerts, History (World Bank 2012–2025 + live-vs-baseline) and Controls (window, country focus, plume, registry). Click the open section again to collapse the dossier and give the globe the full width.
- **PyraCopilot** docks into the dossier column instead of floating over the map.
- **Mobile.** The rail becomes a bottom dock, and dossiers and Copilot open as full-height sheets.
- **Design language.** An ember / ice palette, *Instrument Serif* display type with Space Grotesk and JetBrains Mono, and `prefers-reduced-motion` support.

### 🎬 Orbital Tour
Press **Tour** on the globe, or **T**. The camera flies a pitched, letterboxed route through the six biggest CO₂e basins in the current view. A caption card shows each basin's operator, CO₂e, site count, peak FRP and gas burned. Use ← / → to step, Space to pause and Esc to exit.

### ⌘ Command palette
Press **Ctrl / ⌘ + K** (or `/`) to search all **7,110 fields**, every country with live detections, the top 250 hotspots by FRP, and every console command. Pick a result to fly there or run the command.

| Key | Action | Key | Action |
|-----|--------|-----|--------|
| `1`–`6` | Intel · Impact · Emitters · Alerts · History · Controls | `T` | Orbital tour |
| `R` | Recenter globe | `O` | Toggle auto-orbit |
| `N` | Toggle day / night line | `P` | Toggle wind plume |
| `C` | PyraCopilot | `A` | Asset registry |
| `Space` | Play / pause orbital passes | `Ctrl K` | Command palette |

### 🌍 Climate Impact
A new dossier section for the current focus:
- the annualised CO₂e run-rate
- what that equals in cars, homes, transatlantic seats and tree seedlings
- carbon-cost exposure at EU ETS, the US social cost of carbon or a custom price
- the gas volume and thermal energy burned
- the share from routine vs transient flaring
- a country breakdown you can click to focus

Each detection is counted as one day of flaring at its measured rate. The equivalence factors are approximate.

### 🌗 Live day / night terminator
The globe shades the night hemisphere and draws the terminator line and the sub-solar point, updated every minute. The HUD shows what share of live sites are in darkness right now, and whether the point under your cursor is in day or night. VIIRS reads flares best at night.

Design tokens and the console layout live in `frontend/src/observatory.css`, which loads after `index.css` (the component styles).

---

## ✨ Key Features

### 🗺️ Global Flare & Infrastructure Map
- Interactive Mapbox GL JS globe with real-time satellite flare detection markers
- Color-coded by emission intensity (green → orange → red)
- Click any flare site for a **Digital Twin Facility Card** with emissions breakdown and matched field metadata
- **Global Asset Overlay**: 7,110 verified oil & gas production fields and offshore platforms across 93 countries (Global Energy Monitor GOGET)
- Distinct visual badges for **⚓ Offshore Drilling Rigs / Platforms** vs. **🏭 Onshore Shale Fields**

### 🧭 Sub-Millisecond 3D KDTree Attribution
- High-performance spatial indexing via spherical 3D Cartesian `cKDTree`
- Snaps satellite flare hotspots to real verified fields within 15 km in **< 0.05 ms**
- Deterministically identifies operating company, asset name, country, and baseline production capacity without expensive LLM guesswork

### 📍 Border-Accurate Country Geolocation
- Every detection's country comes from **where it actually is**, not from the FIRMS search box that fetched it (boxes overlap borders, e.g. Kuwait ↔ Iraq ↔ Iran)
- Point-in-polygon test against **Natural Earth 1:10m** national borders (`data/countries.json.gz`, built by `data/build_countries.py`)
- Offshore flares take the nearest coastline (≤ 400 km); on land, a flare only matches a field in another country if it sits within 3 km of the border
- Duplicate detections from overlapping search boxes are removed, and each site shows how its country was located in **Data Provenance**

### 🌬️ Plume Simulator
- Real-time wind vector visualization using Open-Meteo atmospheric data
- Animated smoke plume dispersion modeling per active flare site
- Adjustable opacity and toggle controls

### 🤖 PetroCopilot AI (Multi-Model Resilient)
- Official **`google-genai` SDK** integration with `gemini-2.5-flash`
- **Multi-Provider Fallback Loop**: Automatically cycles through **Groq** (`llama-3.3-70b-versatile`), **Mistral** (`mistral-small-latest`), and **OpenRouter** if the primary model hits quotas or rate limits
- Context-aware tool calling — executes live data queries, calculates carbon tax liabilities (EU CBAM, CORSIA, US EPA), and controls map pan/zoom

### 📊 Analytics Dashboard
- **KPI Cards** — Total detections, active sites, CO₂ (kt), anomaly count, countries affected
- **Emissions Pulse** — Global emissions trend indicator (Normal / Elevated / Critical / Declining)
- **Company Leaderboard** — Top emitters ranked by CO₂ with risk levels and efficiency scores
- **Anomaly Intelligence Chart** — Daily CO₂ trend with anomaly spike overlay
- **ESG Alert Feed** — Real-time anomaly alerts with severity (medium / high / critical)

### 📈 Historical Analysis
- **World Bank Flaring Trends (2012–2025)** — Official annual BCM data from World Bank GFMR / NOAA VIIRS (including the 2026 GFMR Report release covering 2025)
- **Country Deep-Dive** — Per-country historical flaring with interactive charts
- **2025 Baseline Comparison** — Live satellite rate vs World Bank annual baseline with automated deviation analysis and surge alerts

### 💰 Market Correlation
- **Live Oil Prices** — WTI, Brent, Natural Gas from Yahoo Finance (15-min cache)
- **Correlation Chart** — Flaring activity vs crude oil price correlation
- **Gas Value Estimation** — USD value of flared gas per site (Henry Hub proxy)

### 📤 Well & Asset Database Center
- Comprehensive explorer modal for all **7,110 global extraction assets**
- Filter by **All 93 Countries**, **Type** (⚓ Offshore Platforms / 🏭 Onshore Fields), and **Status** (⚡ Active with flares / ◯ Dormant)
- Real-time search by field name, operator, or basin with interactive map fly-to navigation
- One-click **CSV export** of all current flare detections with full metadata

---

## 🏗️ Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                        DATA SOURCES                              │
│  NASA FIRMS VIIRS NRT (375m) ─── Climate TRACE v6               │
│  Global Energy Monitor (GEM) GOGET (7,110 fields, 93 countries)  │
│  Open-Meteo Wind API ─── Yahoo Finance ─── World Bank GFMR      │
└──────────────┬───────────────────────────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────────────────┐
│                   BACKEND (FastAPI + Python)                      │
│                                                                   │
│  /api/flares         → VIIRS fetch → filter → DBSCAN cluster     │
│  /api/top_emitters   → 3D KDTree attribution → Elvidge emissions │
│  /api/alerts         → 2σ anomaly detection → severity tagging   │
│  /api/pulse          → Global emissions pulse trend indicator    │
│  /api/chat           → PetroCopilot (Gemini + Groq/Mistral)      │
│  /api/wind           → Open-Meteo wind vectors per flare site    │
│  /api/oil_prices     → Yahoo Finance (WTI, Brent, NatGas)       │
│  /api/wb_trends      → World Bank historical flaring (2012-2024) │
│  /api/compare_2024   → Live vs 2024 WB baseline deviation       │
│  /api/known_wells    → 7,110 verified fields & offshore platforms│
└──────────────┬───────────────────────────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────────────────┐
│      FRONTEND — PYRA Observatory (React + Vite + Mapbox GL JS)   │
│  HeroIntro → console: InstrumentStrip · GlobeStage · dossier     │
│  GlobalMap ─── KPICards ─── CompanyLeaderboard ─── AlertFeed     │
│  EmissionsPulse ─── AnomalyIntelligenceChart ─── OilPriceTicker  │
│  HistoricalFlaringChart ─── CompareBaseline2024 ─── FacilityCard │
│  PetroCopilot ─── PlumeLayer ─── PlumeControls ─── WellDatabase │
└──────────────────────────────────────────────────────────────────┘
```

---

## 🚀 Quick Start (Local Development)

### Prerequisites
- **Python 3.10+** — [python.org](https://python.org)
- **Node.js 20+** — [nodejs.org](https://nodejs.org)

### 1. Clone & Configure

```bash
git clone https://github.com/Yashank11/Petro_1201.git
cd Petro_1201
```

Copy `.env.example` to `.env` in the project root and fill in your keys. The frontend reads `VITE_MAPBOX_TOKEN` and `VITE_API_BASE` from `frontend/.env` (dev) and `frontend/.env.production` (build):

```env
FIRMS_MAP_KEY=your_nasa_firms_key
VITE_MAPBOX_TOKEN=your_mapbox_token
VITE_API_BASE=http://localhost:8000
GEMINI_API_KEY=your_gemini_api_key
GROQ_API_KEY=your_groq_api_key_optional
MISTRAL_API_KEY=your_mistral_key_optional
OPENROUTER_API_KEY=your_openrouter_key_optional
```

### 2. Start Backend

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

API docs → [http://localhost:8000/docs](http://localhost:8000/docs)

### 3. Start Frontend

```bash
cd frontend
npm install
npm run dev
```

Observatory → [http://localhost:5173/Petro_1201/](http://localhost:5173)

---

## 📡 API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/flares?days=5` | GET | GeoJSON FeatureCollection of clustered flare sites with operator & offshore flags |
| `/api/top_emitters?days=5&limit=20` | GET | Ranked company emitters with risk levels |
| `/api/alerts?days=5` | GET | Anomaly spike alerts (>2σ above baseline) |
| `/api/trends?days=5` | GET | Daily CO₂ time-series (kt) |
| `/api/summary?days=5` | GET | KPI summary statistics |
| `/api/pulse?days=5` | GET | Global emissions pulse indicator (NORMAL / ELEVATED / CRITICAL / DECLINING) |
| `/api/country_emissions` | GET | Country-level Climate TRACE data |
| `/api/known_wells` | GET | GeoJSON of 7,110 verified fields & offshore platforms (GEM GOGET) |
| `/api/oil_prices` | GET | Live WTI, Brent, NatGas prices + 10-day history |
| `/api/wind?days=5` | GET | Wind vectors for plume simulation |
| `/api/wb_trends?top_n=10` | GET | World Bank annual flaring trends (2012–2024) |
| `/api/wb_country_history?country=Iran` | GET | Single country flaring history |
| `/api/wb_locations?country=&year=` | GET | Per-site WB flaring data (156k records) |
| `/api/wb_countries` | GET | All countries in WB dataset |
| `/api/compare_2024?days=5` | GET | Live vs 2024 WB baseline comparison |
| `/api/chat` | POST | PetroCopilot AI conversational endpoint (Gemini with multi-LLM fallbacks) |
| `/health` | GET | Backend health check with asset count breakdown |

---

## ⚙️ Processing Pipeline

```
1. FETCH    → NASA FIRMS VIIRS NRT data (8 major oil basins, configurable 1-5 day window)
2. FILTER   → Industrial flares only (type 2/3), brightness > 1600K, FRP > 1 MW
   LOCATE   → De-duplicate overlapping search boxes; country from Natural Earth
              1:10m borders (offshore → nearest coastline)
3. CLUSTER  → DBSCAN (eps = 1 km, haversine metric) to merge co-located detections
4. ATTRIBUTE→ 3D cKDTree spatial matching against 7,110 verified fields (15 km radius)
              Sets exact operator, asset name, offshore platform tag, and production capacity;
              falls back to basin weighted distribution if outside known fields
5. EMIT     → Elvidge 2016: log₁₀(V_gas) = 1.40 + 1.55 × log₁₀(FRP_MW)
6. CO₂      → CO₂_eq = V_gas × 0.8 kg/m³ × 2.86 kg/kg × regional_factor (IPCC AR6)
7. VALUE    → Gas USD = V_gas × 38 MJ/scm ÷ 1055 × $3.5/MMBtu (Henry Hub proxy)
8. ANOMALY  → Rolling 2σ spike detection with severity classification
```

---

## 🌐 Deployment

| Service | Platform | URL |
|---------|----------|-----|
| Frontend | GitHub Pages | [Yashank11.github.io/Petro_1201](https://Yashank11.github.io/Petro_1201/) |
| Backend | Render (Free) | [petro-backend.onrender.com](https://petro-backend.onrender.com/docs) |

### Deploy Frontend (GitHub Pages)
```bash
cd frontend
npm run deploy
```

### Deploy Backend (Render)
Render auto-deploys from the `main` branch using the included `render.yaml` blueprint.

---

## 📁 Project Structure

```
petro/
├── backend/
│   ├── main.py                  # FastAPI app with all endpoints
│   ├── requirements.txt         # Python dependencies
│   ├── api/
│   │   ├── firms.py             # NASA FIRMS VIIRS data fetcher
│   │   ├── climatetrace.py      # Climate TRACE country emissions
│   │   ├── copilot.py           # PetroCopilot AI (Gemini + Groq/Mistral fallbacks)
│   │   └── wind.py              # Open-Meteo wind vector API
│   ├── processing/
│   │   ├── clustering.py        # DBSCAN spatial clustering
│   │   ├── emission_factors.py  # Elvidge FRP → gas volume → CO₂
│   │   ├── anomaly.py           # Statistical anomaly detection
│   │   ├── geolocate.py         # Border-accurate country lookup (point-in-polygon)
│   │   └── attribution.py       # 3D cKDTree asset & operator attribution
│   └── data/
│       ├── wells_database.py    # 3D cKDTree spatial index for 7,110 fields
│       ├── countries.json.gz    # Natural Earth 1:10m country borders (compact)
│       ├── build_countries.py   # Rebuilds countries.json.gz from Natural Earth GeoJSON
│       ├── oil_gas_fields.json  # 7,110 GEM GOGET verified assets (93 countries)
│       ├── ingest_fields.py     # GEM GOGET ingestion utility
│       ├── worldbank_flaring.py # WB GFMR data processor
│       ├── wb_flaring_by_economy_2012_2025.xlsx   # WB annual BCM by country
│       └── wb_flaring_by_location_2012_2024.xlsx  # WB per-site BCM
├── frontend/
│   ├── src/
│   │   ├── App.jsx              # Console shell (header, rail, strip, stage, timeline, dossier)
│   │   ├── api/client.js        # Axios API client (all backend endpoints)
│   │   ├── index.css            # Component styles
│   │   ├── observatory.css      # Design tokens + observatory layout
│   │   ├── lib/sun.js           # Solar geometry for the day/night terminator
│   │   └── components/          # 25 React components (GlobeStage, OrbitalTour, CommandPalette, ImpactPanel, …)
│   ├── vite.config.js           # Vite + proxy config
│   └── package.json
├── render.yaml                  # Render deployment blueprint
├── .env.example                 # Environment variable template
└── .gitignore
```

---

## 📚 Data Sources & Citations

| Source | Usage | Reference |
|--------|-------|-----------|
| **Global Energy Monitor (GEM)** | Global Oil & Gas Extraction Tracker (GOGET) — 7,110 verified fields & offshore platforms (CC BY 4.0) | [globalenergymonitor.org](https://globalenergymonitor.org/projects/global-oil-gas-extraction-tracker/) |
| **NASA FIRMS VIIRS** | Real-time fire/flare detection (375m) | [firms.modaps.eosdis.nasa.gov](https://firms.modaps.eosdis.nasa.gov) |
| **Climate TRACE v6** | Country-level sector emissions | [climatetrace.org](https://climatetrace.org) |
| **World Bank GFMR** | Historical flaring volumes (2012–2024) | [worldbank.org/en/programs/gasflaringreduction](https://www.worldbank.org/en/programs/gasflaringreduction) |
| **Elvidge et al. 2016** | FRP → gas volume calibration | *Remote Sensing of Environment* |
| **IPCC AR6** | CO₂ emission factor (2.86 kg CO₂/kg CH₄) | [ipcc.ch](https://www.ipcc.ch) |
| **Natural Earth** | 1:10m admin-0 country borders for flare geolocation (public domain) | [naturalearthdata.com](https://www.naturalearthdata.com) |
| **Open-Meteo** | Wind speed/direction for plume modeling | [open-meteo.com](https://open-meteo.com) |
| **Yahoo Finance** | Live crude oil & natural gas prices | [finance.yahoo.com](https://finance.yahoo.com) |

---

## ⚠️ Disclaimer

Infrastructure and operating company data are sourced from **Global Energy Monitor (GEM GOGET, CC BY 4.0)**. Satellite flaring detections are captured in near-real-time by **NASA FIRMS VIIRS (375m NRT)**, with emissions estimated via the Elvidge 2016 model and IPCC AR6 conversion factors. This platform is intended for research, educational, and ESG awareness purposes.

---

## 📄 License

MIT

---

Built with 🛰️ satellite data, ⚡ real-time APIs, and 🤖 AI.
