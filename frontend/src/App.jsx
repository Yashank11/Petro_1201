import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import KPICards from './components/KPICards'
import CompanyLeaderboard from './components/CompanyLeaderboard'
import AnomalyIntelligenceChart from './components/AnomalyIntelligenceChart'
import AlertFeed from './components/AlertFeed'
import Sidebar from './components/Sidebar'
import WellDatabase from './components/WellDatabase'
import OilPriceTicker from './components/OilPriceTicker'
import FacilityCard from './components/FacilityCard'
import HistoricalFlaringChart from './components/HistoricalFlaringChart'
import CompareBaseline2024 from './components/CompareBaseline2024'
import PetroCopilot from './components/PetroCopilot'
import PlumeControls from './components/PlumeControls'
import TimeLapsePlayer from './components/TimeLapsePlayer'
import HeroIntro from './components/HeroIntro'
import GlobeStage from './components/GlobeStage'
import InstrumentStrip from './components/InstrumentStrip'
import ImpactPanel from './components/ImpactPanel'
import CommandPalette from './components/CommandPalette'
import {
  getSummary, getFlares, getEmitters, getAlerts,
  getTrends, getKnownWells, getOilPrices, getWind,
} from './api/client'

// ── CSV Export ───────────────────────────────────────────────────────────────
function exportFlaresCSV(flares) {
  if (!flares?.features?.length) return
  const headers = [
    'Well/Basin','Company','Country','FRP_MW','CO2_t_day','Gas_Value_USD',
    'Anomaly','Confidence','Date','Lat','Lon',
    'Persistence_Days','Persistence_Pct','Flaring_Type'
  ]
  const rows = flares.features.map(f => {
    const p = f.properties
    const [lon, lat] = f.geometry.coordinates
    return [
      p.well_name || p.basin,
      p.company, p.country,
      p.frp, p.co2_eq_t,
      p.gas_value_usd,
      p.is_anomaly ? 'YES' : 'NO',
      p.attr_confidence ?? '',
      p.date, lat.toFixed(5), lon.toFixed(5),
      p.persistence_days ?? 1,
      p.persistence_pct ? `${p.persistence_pct}%` : '20%',
      p.flaring_type || 'Transient Spike',
    ].map(v => `"${v}"`).join(',')
  })
  const csv = [headers.join(','), ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href = url; a.download = `pyra_flares_${new Date().toISOString().slice(0,10)}.csv`
  a.click(); URL.revokeObjectURL(url)
}

// ── Rail icons ───────────────────────────────────────────────────────────────
const I = {
  intel:    <path d="M4 19V9M10 19V5M16 19v-7M22 19H2" />,
  impact:   <><path d="M12 3v18M6 21h12M4 7h16" /><path d="M4 7l-2.5 6a3 3 0 0 0 5 0L4 7zM20 7l-2.5 6a3 3 0 0 0 5 0L20 7z" /></>,
  search:   <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>,
  emitters: <path d="M12 3c2 3.5 5 5.6 5 9.5A5 5 0 0 1 7 12.5C7 10 8.5 8.6 9.5 7c.4 1.9 1.4 2.8 2.5 3.3C12 7.8 11.6 5.4 12 3z" />,
  alerts:   <><path d="M12 3 2 20h20L12 3z" /><path d="M12 10v4M12 17h.01" /></>,
  history:  <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  controls: <><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>,
  assets:   <><ellipse cx="12" cy="6" rx="8" ry="3" /><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" /></>,
  copilot:  <><path d="M12 3a9 9 0 0 1 9 9c0 4-2.6 7.3-6.2 8.5L12 21l-2.8-.5A9 9 0 0 1 12 3z" /><path d="M8.5 12h.01M12 12h.01M15.5 12h.01" /></>,
  download: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  refresh:  <><path d="M21 12a9 9 0 1 1-3-6.7" /><path d="M21 4v5h-5" /></>,
}
const Icon = ({ name, size = 18 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{I[name]}</svg>
)

const SECTIONS = {
  intel:    { title: 'Intelligence',     sub: 'VIIRS NRT · Elvidge 2016 · IPCC AR6' },
  impact:   { title: 'Climate impact',   sub: 'Run-rate · equivalents · carbon cost' },
  emitters: { title: 'Top emitters',     sub: 'Ranked by CO₂e · 3D KD-tree attribution' },
  alerts:   { title: 'Anomaly feed',     sub: '2σ spikes above rolling baseline' },
  history:  { title: 'Flaring history',  sub: 'World Bank GFMR · 2012 – 2025' },
  controls: { title: 'Mission controls', sub: 'Window · focus · plume · registry' },
}

const isNarrow = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 860px)').matches

// ── Main App ────────────────────────────────────────────────────────────────
export default function App() {
  const [days,          setDays]          = useState(5)
  const [activeCountry, setActiveCountry] = useState('all')
  const [selectedDate,  setSelectedDate]  = useState('all')
  const [isPlaying,     setIsPlaying]     = useState(false)
  const [loading,       setLoading]       = useState(true)
  const [loadingSubtext, setLoadingSubtext] = useState('Ingesting satellite + well data…')
  const [error,         setError]         = useState(null)
  const [wellDBOpen,    setWellDBOpen]    = useState(false)
  const [selectedSite,  setSelectedSite]  = useState(null)

  const [summary,    setSummary]    = useState(null)
  const [flares,     setFlares]     = useState(null)
  const [emitters,   setEmitters]   = useState([])
  const [alerts,     setAlerts]     = useState([])
  const [trends,     setTrends]     = useState([])
  const [knownWells, setKnownWells] = useState(null)

  // Plume simulator state
  const [wind,         setWind]         = useState([])
  const [windLoading,  setWindLoading]  = useState(false)
  const [plumeVisible, setPlumeVisible] = useState(false)
  const [plumeOpacity, setPlumeOpacity] = useState(0.82)

  // Console UI state
  const [introState,  setIntroState]  = useState('shown') // shown | leaving | gone
  const [section,     setSection]     = useState(() => (isNarrow() ? null : 'emitters'))
  const [copilotOpen, setCopilotOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [clock,       setClock]       = useState(new Date())

  const mapRef = useRef(null)

  const fetchAll = useCallback(async () => {
    setLoading(true)
    setLoadingSubtext('Ingesting satellite + well data…')
    setError(null)

    // Render's free tier sleeps; explain the wait if it takes > 5 s
    const timer = setTimeout(() => {
      setLoadingSubtext('Waking the server — Render\'s free tier sleeps when idle. This takes about 50 seconds.')
    }, 5000)

    try {
      const [sumRes, flareRes, emitRes, alertRes, trendRes] = await Promise.all([
        getSummary(days),
        getFlares(days),
        getEmitters(days, 20),
        getAlerts(days),
        getTrends(days),
        getOilPrices(),
      ])
      setSummary(sumRes.data)
      setFlares(flareRes.data)
      setEmitters(emitRes.data)
      setAlerts(alertRes.data)
      setTrends(trendRes.data)
    } catch (e) {
      setError('Cannot reach the backend. Make sure the API is running and awake.')
      console.error(e)
    } finally {
      clearTimeout(timer)
      setLoading(false)
    }
  }, [days])

  // Known wells — static, fetched once
  useEffect(() => {
    getKnownWells()
      .then(res => setKnownWells(res.data))
      .catch(err => console.warn('Known wells fetch failed:', err))
  }, [])

  useEffect(() => { fetchAll() }, [fetchAll])

  // Wind vectors (non-blocking, after main data)
  useEffect(() => {
    if (loading) return
    setWindLoading(true)
    getWind(days)
      .then(res => {
        setWind(res.data || [])
        setPlumeVisible(v => v || (res.data?.length > 0))
      })
      .catch(err => console.warn('Wind fetch failed:', err))
      .finally(() => setWindLoading(false))
  }, [days, loading]) // eslint-disable-line react-hooks/exhaustive-deps

  // PyraCopilot can set the country filter
  useEffect(() => {
    const handler = (e) => {
      const country = e.detail?.country
      if (country) setActiveCountry(country)
    }
    window.addEventListener('copilot:filter', handler)
    return () => window.removeEventListener('copilot:filter', handler)
  }, [])

  useEffect(() => { const id = setInterval(() => setClock(new Date()), 1000); return () => clearInterval(id) }, [])

  // Keep the WebGL canvas sized after layout transitions
  useEffect(() => {
    const t = setTimeout(() => mapRef.current?.__resize?.(), 520)
    return () => clearTimeout(t)
  }, [section])

  // Country matching helper (handles USA / United States etc.)
  const matchesCountry = useCallback((itemCountry, targetCountry) => {
    if (!targetCountry || targetCountry === 'all') return true
    if (!itemCountry) return false
    const item = String(itemCountry).trim().toLowerCase()
    const target = String(targetCountry).trim().toLowerCase()
    if (item === target) return true
    if ((target === 'usa' || target === 'united states') && (item === 'usa' || item === 'united states')) return true
    return item.includes(target) || target.includes(item)
  }, [])

  const availableDates = useMemo(() => {
    if (!flares?.features) return []
    const s = new Set()
    flares.features.forEach(f => { if (f.properties?.date) s.add(f.properties.date) })
    return Array.from(s).sort()
  }, [flares])

  // Days the data actually covers. FIRMS "last N days" spans N+2 UTC dates,
  // so window totals are divided by observed dates, not the requested window.
  const windowDays = selectedDate !== 'all' ? 1 : (availableDates.length || days)

  const dateStats = useMemo(() => {
    if (!flares?.features) return {}
    const stats = {}
    flares.features.forEach(f => {
      const d = f.properties?.date
      if (!d) return
      if (!stats[d]) stats[d] = { count: 0, co2: 0, frp: 0 }
      stats[d].count += 1
      stats[d].co2 += f.properties?.co2_eq_t || 0
      stats[d].frp += f.properties?.frp || 0
    })
    return stats
  }, [flares])

  const visibleFlares = useMemo(() => {
    if (!flares) return null
    const filtered = (flares.features || []).filter(f =>
      matchesCountry(f.properties?.country, activeCountry) &&
      (selectedDate === 'all' || f.properties?.date === selectedDate)
    )
    return { ...flares, features: filtered }
  }, [flares, activeCountry, selectedDate, matchesCountry])

  // KPI summary recalculated for the active country/date
  const currentSummary = useMemo(() => {
    if (!summary) return null
    if (activeCountry === 'all' && selectedDate === 'all') return summary
    const filtered = visibleFlares?.features || []
    const activeSites = filtered.length
    const totalDetections = filtered.reduce((a, f) => a + (f.properties?.cluster_size || 1), 0)
    const totalCo2Kt = filtered.reduce((a, f) => a + (f.properties?.co2_eq_t || 0), 0) / 1000
    const totalGasUsd = filtered.reduce((a, f) => a + (f.properties?.gas_value_usd || 0), 0)
    const anomalyCount = filtered.filter(f => f.properties?.is_anomaly).length
    const avgFrp = activeSites > 0 ? filtered.reduce((a, f) => a + (f.properties?.frp || 0), 0) / activeSites : 0
    return {
      ...summary,
      total_detections: totalDetections,
      active_sites: activeSites,
      total_co2_kt: Number(totalCo2Kt.toFixed(2)),
      anomaly_count: anomalyCount,
      total_gas_value_usd: Math.round(totalGasUsd),
      avg_frp_mw: Number(avgFrp.toFixed(1)),
      countries_affected: activeSites > 0 ? (activeCountry !== 'all' ? 1 : new Set(filtered.map(f => f.properties?.country)).size) : 0,
    }
  }, [summary, visibleFlares, activeCountry, selectedDate])

  const currentEmitters = useMemo(() => {
    if (activeCountry === 'all') return emitters || []
    return (emitters || []).filter(e => matchesCountry(e.country, activeCountry) || matchesCountry(e.basin, activeCountry))
  }, [emitters, activeCountry, matchesCountry])

  const currentAlerts = useMemo(() => {
    if (activeCountry === 'all') return alerts || []
    return (alerts || []).filter(a => matchesCountry(a.country, activeCountry))
  }, [alerts, activeCountry, matchesCountry])

  const handleFlyTo = useCallback((lon, lat) => {
    mapRef.current?.__flyTo?.(lon, lat, 12)
    setWellDBOpen(false)
  }, [])

  const handleSelectSite = useCallback((props) => setSelectedSite(props), [])

  // ── Keyboard shortcuts ──────────────────────────────────────────────────
  useEffect(() => {
    if (introState !== 'gone') return
    const ORDER = ['intel', 'impact', 'emitters', 'alerts', 'history', 'controls']
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen(o => !o); return }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (paletteOpen || e.target?.closest?.('input, textarea, select, [contenteditable]')) return
      const k = e.key.toLowerCase()
      if (k === '/' || k === '?') { e.preventDefault(); setPaletteOpen(true); return }
      const n = Number(k)
      if (n >= 1 && n <= ORDER.length) { setCopilotOpen(false); setSection(s => (s === ORDER[n - 1] ? null : ORDER[n - 1])); return }
      const map = {
        t: () => window.dispatchEvent(new CustomEvent('pyra:tour')),
        r: () => window.dispatchEvent(new CustomEvent('pyra:recenter')),
        o: () => window.dispatchEvent(new CustomEvent('pyra:orbit')),
        n: () => window.dispatchEvent(new CustomEvent('pyra:night')),
        p: () => setPlumeVisible(v => !v),
        c: () => setCopilotOpen(o => !o),
        a: () => setWellDBOpen(true),
        ' ': () => setIsPlaying(p => !p),
      }
      if (map[k]) { e.preventDefault(); map[k]() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [introState, paletteOpen])

  const enter = () => {
    setIntroState('leaving')
    setTimeout(() => { setIntroState('gone'); mapRef.current?.__resize?.() }, 900)
  }

  // Rail behaviour: clicking the open section collapses the dossier (focus mode)
  const openSection = (id) => {
    setCopilotOpen(false)
    setSection(s => (s === id ? null : id))
  }
  const toggleCopilot = () => setCopilotOpen(o => !o)

  const focusLabel = activeCountry === 'all' ? 'Global watch' : activeCountry
  const utc = clock.toISOString().slice(11, 19)
  const meta = section ? SECTIONS[section] : null
  const wide = section === 'history'

  const emit = (name) => window.dispatchEvent(new CustomEvent(name))
  const flyTo = (lon, lat, zoom) => mapRef.current?.__flyTo?.(lon, lat, zoom)

  const commands = [
    { id: 'tour',     label: 'Start orbital tour',          sub: 'Cinematic fly-through of the top CO₂e hotspots', keys: ['T'], run: () => emit('pyra:tour'), keywords: 'cinematic fly play' },
    { id: 'impact',   label: 'Open climate impact',         sub: 'Run-rate, equivalents, carbon cost', keys: ['2'], run: () => { setCopilotOpen(false); setSection('impact') }, keywords: 'carbon tax cost equivalents' },
    { id: 'copilot',  label: 'Ask PyraCopilot',             sub: 'AI analyst with live data tools', keys: ['C'], run: () => setCopilotOpen(true), keywords: 'ai chat gemini' },
    { id: 'recenter', label: 'Recenter globe',              keys: ['R'], run: () => emit('pyra:recenter'), keywords: 'reset home' },
    { id: 'orbit',    label: 'Toggle auto-orbit',           keys: ['O'], run: () => emit('pyra:orbit'), keywords: 'spin rotate' },
    { id: 'night',    label: 'Toggle day / night line',     keys: ['N'], run: () => emit('pyra:night'), keywords: 'terminator sun dark' },
    { id: 'plume',    label: 'Toggle wind plume simulation', keys: ['P'], run: () => setPlumeVisible(v => !v), keywords: 'wind smoke' },
    { id: 'play',     label: 'Play / pause orbital passes', keys: ['Space'], run: () => setIsPlaying(p => !p), keywords: 'timelapse timeline' },
    { id: 'assets',   label: 'Open asset registry',         sub: '7,110 verified fields and platforms', keys: ['A'], run: () => setWellDBOpen(true), keywords: 'wells database fields' },
    { id: 'all',      label: 'Show all regions',            run: () => setActiveCountry('all'), keywords: 'clear reset filter global' },
    { id: 'csv',      label: 'Export visible flares as CSV', run: () => exportFlaresCSV(flares), keywords: 'download' },
    { id: 'refresh',  label: 'Refresh satellite data',      run: () => fetchAll(), keywords: 'reload' },
    ...['intel', 'emitters', 'alerts', 'history', 'controls'].map(id => ({
      id: `go-${id}`, label: `Open ${SECTIONS[id].title.toLowerCase()}`, sub: SECTIONS[id].sub,
      run: () => { setCopilotOpen(false); setSection(id) }, keywords: id,
    })),
  ]

  const RAIL = [
    { id: 'intel',    label: 'Intel' },
    { id: 'impact',   label: 'Impact' },
    { id: 'emitters', label: 'Emitters' },
    { id: 'alerts',   label: 'Alerts', badge: currentAlerts.length || null },
    { id: 'history',  label: 'History' },
    { id: 'controls', label: 'Controls' },
  ]

  return (
    <>
      {introState !== 'gone' && (
        <HeroIntro
          summary={summary}
          loading={loading}
          loadingSubtext={loadingSubtext}
          error={error}
          onEnter={enter}
          leaving={introState === 'leaving'}
        />
      )}

      <div className={`con ${introState === 'gone' ? 'con-live' : ''} ${section ? 'has-dossier' : 'no-dossier'} ${wide ? 'dossier-wide' : ''}`}>
        {/* ── Header ───────────────────────────────────────────────────── */}
        <header className="con-head">
          <div className="con-brand">
            <span className="con-mark"><span /></span>
            <div className="con-brand-text">
              <div className="con-brand-name">PYRA</div>
              <div className="con-brand-sub">Orbital Emissions Observatory</div>
            </div>
          </div>
          <div className="con-head-div" />
          <div className="con-ticker"><OilPriceTicker /></div>
          <div className="con-spacer" />
          <button className="con-search" onClick={() => setPaletteOpen(true)} title="Search and commands">
            <Icon name="search" size={15} />
            <span>Search fields, countries, commands</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className="con-head-stat"><em>Window</em><span>{days} days</span></div>
          <div className="con-head-stat"><em>Focus</em><span>{activeCountry === 'all' ? 'All regions' : activeCountry}</span></div>
          <div className="con-clock"><span className="con-live-dot" /><em>UTC</em>{utc}</div>
          <div className="con-head-actions">
            <button className="con-icon-btn" onClick={() => exportFlaresCSV(flares)} title="Export visible flares as CSV"><Icon name="download" size={16} /></button>
            <button className={`con-icon-btn ${loading ? 'spinning' : ''}`} onClick={fetchAll} title="Refresh data"><Icon name="refresh" size={16} /></button>
          </div>
        </header>

        {/* ── Rail ─────────────────────────────────────────────────────── */}
        <nav className="con-rail" aria-label="Sections">
          {RAIL.map(r => (
            <button
              key={r.id}
              className={`rail-btn ${section === r.id && !copilotOpen ? 'on' : ''}`}
              onClick={() => openSection(r.id)}
              title={SECTIONS[r.id].title}
            >
              <Icon name={r.id} />
              <span>{r.label}</span>
              {r.badge && <b>{r.badge}</b>}
            </button>
          ))}
          <div className="rail-sep" />
          <button className="rail-btn rail-assets" onClick={() => setWellDBOpen(true)} title="Asset registry (7,110 fields)">
            <Icon name="assets" /><span>Assets</span>
          </button>
          <button className={`rail-btn rail-copilot ${copilotOpen ? 'on' : ''}`} onClick={toggleCopilot} title="PyraCopilot AI analyst">
            <Icon name="copilot" /><span>Copilot</span>
          </button>
        </nav>

        {/* ── Instrument strip ─────────────────────────────────────────── */}
        <section className="con-strip">
          <InstrumentStrip summary={currentSummary} trends={trends} loading={loading} windowDays={windowDays} onOpen={(id) => { setCopilotOpen(false); setSection(id) }} />
        </section>

        {/* ── Globe stage ──────────────────────────────────────────────── */}
        <main className="con-stage">
          <GlobeStage
            mapRef={mapRef}
            flares={visibleFlares}
            knownWells={knownWells}
            onSelectSite={handleSelectSite}
            wind={wind}
            plumeVisible={plumeVisible}
            plumeOpacity={plumeOpacity}
            onTogglePlume={() => setPlumeVisible(v => !v)}
            focusLabel={focusLabel}
            days={days}
            loading={loading}
          />
          {error && (
            <div className="stage-error">
              <strong>Backend offline</strong>
              <span>{error}</span>
              <button onClick={fetchAll}>Retry</button>
            </div>
          )}
        </main>

        {/* ── Orbital timeline ─────────────────────────────────────────── */}
        <section className="con-timeline">
          <div className="tl-label"><em>Orbital passes</em><span>{availableDates.length || '—'} days</span></div>
          <div className="tl-host">
            {availableDates.length > 1 ? (
              <TimeLapsePlayer
                dates={availableDates}
                dateStats={dateStats}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                isPlaying={isPlaying}
                onTogglePlay={() => setIsPlaying(p => !p)}
              />
            ) : (
              <span className="tl-empty">{loading ? 'Acquiring passes…' : 'Single pass in window'}</span>
            )}
          </div>
        </section>

        {/* ── Dossier ──────────────────────────────────────────────────── */}
        <aside className={`con-dossier ${section ? 'open' : ''}`} aria-hidden={!section}>
          {meta && (
            <div className="dossier-inner" key={section}>
              <div className="dossier-head">
                <div>
                  <div className="dossier-eyebrow">{meta.sub}</div>
                  <h2 className="dossier-title">{meta.title}</h2>
                </div>
                <button className="dossier-close" onClick={() => setSection(null)} aria-label="Close panel">✕</button>
              </div>

              <div className="dossier-body">
                {section === 'intel' && (
                  <>
                    <div className="d-card">
                      <div className="d-card-title">Emissions trend &amp; anomaly spikes</div>
                      <div className="d-chart"><AnomalyIntelligenceChart trends={trends} loading={loading} /></div>
                    </div>
                    <div className="d-kpis">
                      <KPICards summary={currentSummary} loading={loading} trends={trends} alerts={currentAlerts} flares={visibleFlares} windowDays={windowDays} />
                    </div>
                  </>
                )}

                {section === 'impact' && (
                  <ImpactPanel
                    summary={currentSummary}
                    flares={visibleFlares}
                    days={windowDays}
                    activeCountry={activeCountry}
                    onFocusCountry={setActiveCountry}
                  />
                )}

                {section === 'emitters' && (
                  <div className="leaderboard"><CompanyLeaderboard emitters={currentEmitters} loading={loading} /></div>
                )}

                {section === 'alerts' && <AlertFeed alerts={currentAlerts} loading={loading} />}

                {section === 'history' && (
                  <>
                    <div className="d-card">
                      <div className="d-card-title">Annual flaring volume · BCM</div>
                      <div className="d-history"><HistoricalFlaringChart /></div>
                    </div>
                    <div className="d-card">
                      <div className="d-card-title">Live rate vs World Bank baseline</div>
                      <CompareBaseline2024 days={days} />
                    </div>
                  </>
                )}

                {section === 'controls' && (
                  <>
                    <div className="d-plume">
                      <PlumeControls
                        visible={plumeVisible}
                        onToggle={() => setPlumeVisible(v => !v)}
                        opacity={plumeOpacity}
                        onOpacityChange={setPlumeOpacity}
                        wind={wind}
                        loading={windLoading}
                      />
                    </div>
                    <Sidebar
                      days={days}
                      onDaysChange={setDays}
                      activeCountry={activeCountry}
                      onCountryChange={(c) => { setActiveCountry(c); if (isNarrow()) setSection(null) }}
                      summary={currentSummary}
                      onOpenWellDB={() => setWellDBOpen(true)}
                      mobileOpen={false}
                      onCloseMobile={() => setSection(null)}
                    />
                  </>
                )}
              </div>

              <div className="dossier-foot">
                Operators: Global Energy Monitor GOGET (CC BY 4.0). Emissions: NASA FIRMS VIIRS via Elvidge 2016 &amp; IPCC AR6. For research and ESG analytics.
              </div>
            </div>
          )}
        </aside>

        {/* ── Copilot docks over the dossier column ────────────────────── */}
        {introState === 'gone' && (
          <PetroCopilot
            mapRef={mapRef}
            summary={currentSummary}
            days={days}
            open={copilotOpen}
            onOpenChange={setCopilotOpen}
            hideToggle
          />
        )}
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        commands={commands}
        flares={flares}
        knownWells={knownWells}
        onFlyTo={flyTo}
        onFocusCountry={setActiveCountry}
      />

      {selectedSite && (
        <FacilityCard site={selectedSite} flares={flares} onClose={() => setSelectedSite(null)} />
      )}

      {wellDBOpen && (
        <div className="well-modal-backdrop" onClick={() => setWellDBOpen(false)}>
          <div className="well-modal" onClick={e => e.stopPropagation()}>
            <div className="well-modal-header">
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
                <span className="modal-title">Asset registry</span>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>7,110 verified oil &amp; gas fields and offshore platforms</span>
              </div>
              <button className="well-modal-close" onClick={() => setWellDBOpen(false)}>✕</button>
            </div>
            <WellDatabase knownWells={knownWells} flares={flares} onFlyTo={handleFlyTo} />
          </div>
        </div>
      )}
    </>
  )
}
