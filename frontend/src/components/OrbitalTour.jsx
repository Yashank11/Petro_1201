import { useEffect, useMemo, useRef, useState } from 'react'

const DWELL_MS = 9000
const STOPS = 6

const fmtT = (t) => (t >= 1000 ? `${(t / 1000).toFixed(2)} kt` : `${t.toFixed(0)} t`)
const fmtUsd = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}K` : `$${Math.round(v)}`)

// Group live detections into basins and rank them by CO₂e.
export function buildTourStops(flares, limit = STOPS) {
  const groups = new Map()
  for (const f of flares?.features || []) {
    const p = f.properties || {}
    const key = p.basin || p.country || 'Unattributed'
    let g = groups.get(key)
    if (!g) {
      g = { key, basin: key, country: p.country, co2: 0, gas: 0, sites: 0, anomalies: 0, peak: null, operators: new Map() }
      groups.set(key, g)
    }
    g.co2 += p.co2_eq_t || 0
    g.gas += p.gas_value_usd || 0
    g.sites += 1
    if (p.is_anomaly) g.anomalies += 1
    if (!g.peak || (p.frp || 0) > g.peak.frp) g.peak = { frp: p.frp || 0, coords: f.geometry.coordinates, name: p.well_name }
    if (p.company && !String(p.company).startsWith('Unknown')) g.operators.set(p.company, (g.operators.get(p.company) || 0) + 1)
  }
  return [...groups.values()]
    .sort((a, b) => b.co2 - a.co2)
    .slice(0, limit)
    .map(g => ({
      ...g,
      operator: [...g.operators.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'Operator unresolved',
    }))
}

export default function OrbitalTour({ map, flares, onExit, homeView }) {
  const stops = useMemo(() => buildTourStops(flares), [flares])
  const [idx, setIdx] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [progress, setProgress] = useState(0)
  const startRef = useRef(performance.now())

  // Fly to the current stop
  useEffect(() => {
    if (!map || !stops[idx]) return
    const s = stops[idx]
    const bearing = (idx % 2 ? -1 : 1) * (18 + idx * 6)
    map.stop()
    map.flyTo({
      center: s.peak.coords, zoom: 6.4, pitch: 58, bearing,
      duration: 4200, curve: 1.6, essential: true,
    })
    // After arriving, drift slowly around the site
    const drift = () => map.easeTo({ bearing: bearing + 24, duration: DWELL_MS, easing: t => t })
    map.once('moveend', drift)
    startRef.current = performance.now()
    setProgress(0)
    return () => map.off('moveend', drift)
  }, [map, stops, idx])

  // Progress + auto-advance
  useEffect(() => {
    if (!playing) return
    let raf
    const tick = (t) => {
      const p = Math.min(1, (t - startRef.current) / (DWELL_MS + 2000))
      setProgress(p)
      if (p >= 1) {
        if (idx < stops.length - 1) setIdx(i => i + 1)
        else finish()
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, idx, stops.length]) // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard: ← → space esc
  useEffect(() => {
    const onKey = (e) => {
      if (e.target?.closest?.('input, textarea')) return
      const act = { ArrowRight: next, ArrowLeft: prev, ' ': togglePlay, Escape: finish }[e.key]
      if (!act) return
      e.preventDefault(); e.stopPropagation()
      act()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  function finish() {
    map?.stop()
    if (homeView) map?.flyTo({ ...homeView(), pitch: 0, bearing: 0, duration: 3000, essential: true })
    onExit?.()
  }
  function next() { if (idx < stops.length - 1) setIdx(i => i + 1); else finish() }
  function prev() { if (idx > 0) setIdx(i => i - 1); else { startRef.current = performance.now() } }
  function togglePlay() {
    setPlaying(p => {
      if (!p) startRef.current = performance.now() - progress * (DWELL_MS + 2000)
      return !p
    })
  }

  if (!stops.length) {
    return (
      <div className="tour-card">
        <div className="tour-eyebrow">Orbital tour</div>
        <div className="tour-title">No live detections to tour yet</div>
        <div className="tour-controls"><button className="tour-btn" onClick={onExit}>Close</button></div>
      </div>
    )
  }

  const s = stops[idx]
  return (
    <>
      <div className="tour-letterbox top" />
      <div className="tour-letterbox bottom" />
      <div className="tour-card" key={s.key}>
        <div className="tour-eyebrow">
          <span className="hud-dot" /> Hotspot {idx + 1} of {stops.length} · ranked by CO₂e
        </div>
        <div className="tour-title">{s.basin}</div>
        <div className="tour-sub">{s.country || '—'} · {s.operator}</div>
        <div className="tour-stats">
          <div><em>CO₂e</em><b className="ember">{fmtT(s.co2)}</b></div>
          <div><em>Sites</em><b>{s.sites.toLocaleString()}</b></div>
          <div><em>Peak FRP</em><b>{s.peak.frp.toFixed(1)} MW</b></div>
          <div><em>Gas burned</em><b className="gold">{fmtUsd(s.gas)}</b></div>
        </div>
        {s.anomalies > 0 && <div className="tour-flag">⚠ {s.anomalies} anomalous detection{s.anomalies > 1 ? 's' : ''} in this basin</div>}
        <div className="tour-progress">
          {stops.map((st, i) => (
            <button key={st.key} className="tour-seg" onClick={() => setIdx(i)} title={st.basin}>
              <span style={{ width: i < idx ? '100%' : i === idx ? `${progress * 100}%` : '0%' }} />
            </button>
          ))}
        </div>
        <div className="tour-controls">
          <button className="tour-btn" onClick={prev} aria-label="Previous hotspot">←</button>
          <button className="tour-btn wide" onClick={togglePlay}>{playing ? 'Pause' : 'Play'}</button>
          <button className="tour-btn" onClick={next} aria-label="Next hotspot">→</button>
          <span className="tour-spacer" />
          <button className="tour-btn" onClick={finish}>Exit tour</button>
        </div>
      </div>
    </>
  )
}
