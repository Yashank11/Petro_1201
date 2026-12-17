import { useCallback, useEffect, useRef, useState } from 'react'
import GlobalMap from './GlobalMap'
import EmissionsPulse from './EmissionsPulse'
import OrbitalTour from './OrbitalTour'
import { nightGeoJSON, isNight } from '../lib/sun'

const HOME_CENTER = [50, 22]
const fitZoom = (h) => Math.min(2.2, Math.max(0.6, Math.log2((h || 500) * 0.0040)))
const FRP_STOPS = [
  ['#00d4ff', '<5'], ['#00ff88', '5–15'], ['#ffcc00', '15–40'], ['#ff6b2b', '40–100'], ['#ff3366', '>100'],
]

function fmtLat(v) { return `${Math.abs(v).toFixed(3)}° ${v >= 0 ? 'N' : 'S'}` }
function fmtLon(v) { return `${Math.abs(v).toFixed(3)}° ${v >= 0 ? 'E' : 'W'}` }

const Svg = ({ children }) => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
)

// ── Night layer (live day/night terminator) ─────────────────────────────────
function addNightLayers(map) {
  if (map.getSource('pyra-night')) return
  const g = nightGeoJSON()
  const before = map.getLayer('known-wells-dormant') ? 'known-wells-dormant' : undefined
  map.addSource('pyra-night', { type: 'geojson', data: g.night })
  map.addSource('pyra-terminator', { type: 'geojson', data: g.terminator })
  map.addSource('pyra-sun', { type: 'geojson', data: g.subsolar })
  map.addLayer({
    id: 'pyra-night-fill', type: 'fill', source: 'pyra-night',
    paint: { 'fill-color': '#01020a', 'fill-opacity': 0.42 },
  }, before)
  map.addLayer({
    id: 'pyra-terminator-glow', type: 'line', source: 'pyra-terminator',
    paint: { 'line-color': '#ff9a4d', 'line-width': 6, 'line-blur': 6, 'line-opacity': 0.35 },
  }, before)
  map.addLayer({
    id: 'pyra-terminator-line', type: 'line', source: 'pyra-terminator',
    paint: { 'line-color': '#ffc46b', 'line-width': 1, 'line-opacity': 0.75, 'line-dasharray': [2, 2] },
  }, before)
  map.addLayer({
    id: 'pyra-sun', type: 'circle', source: 'pyra-sun',
    paint: {
      'circle-radius': 9, 'circle-color': '#ffd29a', 'circle-blur': 0.6, 'circle-opacity': 0.9,
      'circle-stroke-width': 1, 'circle-stroke-color': '#fff3dc',
    },
  }, before)
}

function setNightVisible(map, on) {
  ['pyra-night-fill', 'pyra-terminator-glow', 'pyra-terminator-line', 'pyra-sun'].forEach(id => {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
  })
}

export default function GlobeStage({
  mapRef, flares, knownWells, onSelectSite, wind,
  plumeVisible, plumeOpacity, onTogglePlume,
  focusLabel, days, loading,
}) {
  const [map, setMap] = useState(null)
  const [spin, setSpin] = useState(true)
  const [night, setNight] = useState(true)
  const [touring, setTouring] = useState(false)
  const [legendOpen, setLegendOpen] = useState(true)
  const [nightShare, setNightShare] = useState(null)
  const spinRef = useRef(spin)
  const latRef = useRef(null)
  const lonRef = useRef(null)
  const zoomRef = useRef(null)
  const dnRef = useRef(null)

  const homeView = useCallback(() => {
    const el = map?.getContainer()
    return { center: HOME_CENTER, zoom: fitZoom(el ? Math.min(el.clientWidth, el.clientHeight) : 500) }
  }, [map])

  // ── Slow orbital spin while idle at low zoom ────────────────────────────
  useEffect(() => { spinRef.current = spin && !touring }, [spin, touring])

  const spinStep = useCallback(() => {
    if (!map || !spinRef.current) return
    if (map.getZoom() > 4.2) return
    const c = map.getCenter()
    c.lng -= 3
    map.easeTo({ center: c, duration: 1000, easing: n => n })
  }, [map])

  useEffect(() => {
    if (!map) return
    const stop = () => setSpin(false)
    map.on('moveend', spinStep)
    map.on('mousedown', stop)
    map.on('touchstart', stop)
    map.on('wheel', stop)
    return () => {
      map.off('moveend', spinStep)
      map.off('mousedown', stop)
      map.off('touchstart', stop)
      map.off('wheel', stop)
    }
  }, [map, spinStep])

  useEffect(() => { if (spin && !touring) spinStep() }, [spin, touring, spinStep])

  // ── Day/night terminator, refreshed every minute ────────────────────────
  useEffect(() => {
    if (!map) return
    addNightLayers(map)
    const refresh = () => {
      const g = nightGeoJSON()
      map.getSource('pyra-night')?.setData(g.night)
      map.getSource('pyra-terminator')?.setData(g.terminator)
      map.getSource('pyra-sun')?.setData(g.subsolar)
    }
    const id = setInterval(refresh, 60_000)
    return () => clearInterval(id)
  }, [map])

  useEffect(() => { if (map) setNightVisible(map, night) }, [map, night])

  // Share of detected sites currently in darkness
  useEffect(() => {
    const feats = flares?.features || []
    if (!feats.length) { setNightShare(null); return }
    const calc = () => {
      const now = new Date()
      const n = feats.reduce((a, f) => a + (isNight(f.geometry.coordinates[0], f.geometry.coordinates[1], now) ? 1 : 0), 0)
      setNightShare(Math.round((n / feats.length) * 100))
    }
    calc()
    const id = setInterval(calc, 60_000)
    return () => clearInterval(id)
  }, [flares])

  // ── Live cursor coordinates (written straight to the DOM, no re-render) ─
  useEffect(() => {
    if (!map) return
    let raf = 0
    const write = (lngLat) => {
      if (latRef.current) latRef.current.textContent = fmtLat(lngLat.lat)
      if (lonRef.current) lonRef.current.textContent = fmtLon(lngLat.lng)
      if (dnRef.current) dnRef.current.textContent = isNight(lngLat.lng, lngLat.lat) ? 'Night' : 'Day'
    }
    const onMove = (e) => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => write(e.lngLat))
    }
    const onZoom = () => { if (zoomRef.current) zoomRef.current.textContent = map.getZoom().toFixed(1) }
    write(map.getCenter()); onZoom()
    map.on('mousemove', onMove)
    map.on('zoom', onZoom)
    return () => { map.off('mousemove', onMove); map.off('zoom', onZoom); cancelAnimationFrame(raf) }
  }, [map])

  const resetView = useCallback(() => {
    if (!map) return
    map.flyTo({ ...homeView(), pitch: 0, bearing: 0, duration: 2200, essential: true })
  }, [map, homeView])

  const startTour = useCallback(() => { setSpin(false); setTouring(true) }, [])

  // ── Commands from the palette / keyboard shortcuts ──────────────────────
  useEffect(() => {
    const handlers = {
      'pyra:tour': startTour,
      'pyra:recenter': resetView,
      'pyra:orbit': () => setSpin(s => !s),
      'pyra:night': () => setNight(n => !n),
    }
    const entries = Object.entries(handlers)
    entries.forEach(([k, fn]) => window.addEventListener(k, fn))
    return () => entries.forEach(([k, fn]) => window.removeEventListener(k, fn))
  }, [startTour, resetView])

  const siteCount = flares?.features?.length ?? 0

  return (
    <div className={`stage ${touring ? 'touring' : ''}`}>
      <GlobalMap
        ref={mapRef}
        flares={flares}
        knownWells={knownWells}
        onSelectSite={onSelectSite}
        wind={wind}
        plumeVisible={plumeVisible}
        plumeOpacity={plumeOpacity}
        onMapReady={setMap}
      />

      {/* Decorative optics — never intercept pointer events */}
      <div className="stage-optics" aria-hidden="true">
        <div className="stage-vignette" />
        <div className="stage-sweep" />
        <div className="stage-reticle"><i /><i /><i /></div>
        <span className="corner tl" /><span className="corner tr" /><span className="corner bl" /><span className="corner br" />
      </div>

      {/* Top-left: title + legend */}
      <div className="hud hud-tl">
        <div className="hud-eyebrow"><span className="hud-dot" />Live globe · VIIRS 375 m</div>
        <div className="hud-title">{focusLabel}</div>
        <div className="hud-meta">
          {loading && !siteCount ? 'Acquiring satellite passes…' : `${siteCount.toLocaleString()} sites in view · ${days}-day window`}
        </div>
        {night && nightShare != null && (
          <div className="hud-meta hud-night">◐ {nightShare}% of sites in darkness now</div>
        )}

        <div className={`hud-legend ${legendOpen ? 'open' : ''}`}>
          <button className="hud-legend-head" onClick={() => setLegendOpen(o => !o)}>
            <span>Fire radiative power · MW</span><span className="chev">{legendOpen ? '−' : '+'}</span>
          </button>
          {legendOpen && (
            <>
              <div className="hud-ramp">
                {FRP_STOPS.map(([c, l]) => (
                  <div key={l} className="hud-ramp-seg"><span style={{ background: c, boxShadow: `0 0 8px ${c}` }} /><em>{l}</em></div>
                ))}
              </div>
              <div className="hud-keys">
                <span><i className="k-anom" />Anomaly</span>
                <span><i className="k-match" />Matched field</span>
                <span><i className="k-dorm" />Dormant field</span>
                <span><i className="k-unat" />Unattributed</span>
                {night && <span><i className="k-term" />Day / night line</span>}
                {night && <span><i className="k-sun" />Sun overhead</span>}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Top-right: global pulse */}
      <div className="hud hud-tr"><EmissionsPulse /></div>

      {/* Bottom-left: coordinates */}
      <div className="hud hud-bl">
        <div className="hud-coord"><em>LAT</em><span ref={latRef}>—</span></div>
        <div className="hud-coord"><em>LON</em><span ref={lonRef}>—</span></div>
        <div className="hud-coord"><em>ZOOM</em><span ref={zoomRef}>—</span></div>
        <div className="hud-coord"><em>SKY</em><span ref={dnRef}>—</span></div>
      </div>

      {/* Bottom-right: globe controls */}
      <div className="hud hud-br">
        <button className="hud-btn tour" onClick={startTour} title="Cinematic tour of the top hotspots (T)">
          <Svg><path d="M5 4l14 8-14 8V4z" /></Svg>
          <span>Tour</span>
        </button>
        <button className={`hud-btn ${night ? 'on' : ''}`} onClick={() => setNight(n => !n)} title="Live day/night terminator (N)">
          <Svg><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></Svg>
          <span>Night</span>
        </button>
        <button className={`hud-btn ${plumeVisible ? 'on' : ''}`} onClick={onTogglePlume} title="Wind plume simulation (P)">
          <Svg><path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h8" /></Svg>
          <span>Plume</span>
        </button>
        <button className={`hud-btn ${spin ? 'on' : ''}`} onClick={() => setSpin(s => !s)} title="Auto-rotate the globe (O)">
          <Svg><path d="M21 12a9 9 0 1 1-3-6.7" /><path d="M21 4v5h-5" /></Svg>
          <span>Orbit</span>
        </button>
        <button className="hud-btn" onClick={resetView} title="Reset to global view (R)">
          <Svg><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="2" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></Svg>
          <span>Recenter</span>
        </button>
      </div>

      {touring && map && (
        <OrbitalTour map={map} flares={flares} homeView={homeView} onExit={() => setTouring(false)} />
      )}
    </div>
  )
}
