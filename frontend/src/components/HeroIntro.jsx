import { useEffect, useRef } from 'react'
import CountUp from './CountUp'

// ── Canvas: a rotating dotted planet with rising embers ─────────────────────
function OrbitCanvas() {
  const ref = useRef(null)
  useEffect(() => {
    const cv = ref.current, ctx = cv.getContext('2d')
    let w, h, dpr, raf
    const pts = []
    // Fibonacci sphere — evenly distributed points
    const N = 1400
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2
      const r = Math.sqrt(1 - y * y)
      const th = Math.PI * (3 - Math.sqrt(5)) * i
      const hot = Math.random() < 0.035
      pts.push({ x: Math.cos(th) * r, y, z: Math.sin(th) * r, hot, ph: Math.random() * 6.28 })
    }
    const embers = Array.from({ length: 70 }, () => ({
      x: Math.random(), y: Math.random(), v: 0.0006 + Math.random() * 0.0014, s: Math.random() * 1.8 + 0.4,
    }))
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = cv.clientWidth; h = cv.clientHeight
      cv.width = w * dpr; cv.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize(); window.addEventListener('resize', resize)
    let a = 0
    const draw = (t) => {
      ctx.clearRect(0, 0, w, h)
      const R = Math.min(w, h) * 0.38
      const cx = w * 0.68, cy = h * 0.55
      a += 0.0018
      const ca = Math.cos(a), sa = Math.sin(a), tilt = 0.38
      const ct = Math.cos(tilt), st = Math.sin(tilt)
      // atmosphere glow
      const g = ctx.createRadialGradient(cx, cy, R * 0.85, cx, cy, R * 1.35)
      ctx.fillStyle = 'rgba(6,8,16,0.9)'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill()
      g.addColorStop(0, 'rgba(255,122,47,0.16)'); g.addColorStop(1, 'rgba(255,122,47,0)')
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.35, 0, 7); ctx.fill()
      for (const p of pts) {
        let x = p.x * ca - p.z * sa, z = p.x * sa + p.z * ca
        let y = p.y * ct - z * st; z = p.y * st + z * ct
        if (z < -0.05) continue
        const px = cx + x * R, py = cy + y * R
        if (p.hot) {
          const fl = 0.6 + 0.4 * Math.sin(t / 260 + p.ph)
          ctx.fillStyle = `rgba(255,${120 + fl * 60 | 0},40,${0.5 + z * 0.5})`
          ctx.shadowColor = '#ff7a2f'; ctx.shadowBlur = 12 * fl
          ctx.beginPath(); ctx.arc(px, py, 1.6 + fl * 1.6, 0, 7); ctx.fill()
          ctx.shadowBlur = 0
        } else {
          ctx.fillStyle = `rgba(170,215,255,${0.18 + z * 0.6})`
          ctx.fillRect(px, py, 1.6, 1.6)
        }
      }
      // orbit ring + satellite
      ctx.strokeStyle = 'rgba(139,233,255,0.18)'; ctx.lineWidth = 1
      ctx.beginPath(); ctx.ellipse(cx, cy, R * 1.25, R * 0.32, -0.35, 0, 7); ctx.stroke()
      const sp = t / 2400
      const sx = cx + Math.cos(sp) * R * 1.25 * Math.cos(-0.35) - Math.sin(sp) * R * 0.32 * Math.sin(-0.35)
      const sy = cy + Math.cos(sp) * R * 1.25 * Math.sin(-0.35) + Math.sin(sp) * R * 0.32 * Math.cos(-0.35)
      ctx.fillStyle = '#e8fbff'; ctx.shadowColor = '#8be9ff'; ctx.shadowBlur = 16
      ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, 7); ctx.fill(); ctx.shadowBlur = 0
      // embers
      for (const e of embers) {
        e.y -= e.v; if (e.y < -0.02) { e.y = 1.02; e.x = Math.random() }
        ctx.fillStyle = `rgba(255,150,70,${0.25 + 0.5 * e.y})`
        ctx.beginPath(); ctx.arc(e.x * w, e.y * h, e.s, 0, 7); ctx.fill()
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize) }
  }, [])
  return <canvas ref={ref} className="hero-canvas" />
}

export default function HeroIntro({ summary, loading, loadingSubtext, error, onEnter, leaving }) {
  return (
    <div className={`hero ${leaving ? 'hero-leaving' : ''}`}>
      <OrbitCanvas />
      <div className="hero-grain" />
      <div className="hero-content">
        <div className="hero-eyebrow"><span className="hero-dot" /> PYRA · Orbital Emissions Observatory</div>
        <h1 className="hero-title">
          Every flare on Earth,<br /><em>seen from orbit.</em>
        </h1>
        <p className="hero-lede">
          NASA VIIRS thermal detections, fused with 7,110 verified oil &amp; gas fields,
          World Bank baselines and live market data. Attributed in under a millisecond.
        </p>

        <div className="hero-stats">
          <div className="hero-stat">
            <div className="hero-stat-num"><CountUp value={summary?.active_sites} /></div>
            <div className="hero-stat-label">active flare sites</div>
          </div>
          <div className="hero-stat">
            <div className="hero-stat-num"><CountUp value={summary?.total_co2_kt} decimals={1} /><small>kt</small></div>
            <div className="hero-stat-label">CO₂e in window</div>
          </div>
          <div className="hero-stat">
            <div className="hero-stat-num"><CountUp value={summary?.countries_affected} /></div>
            <div className="hero-stat-label">countries</div>
          </div>
          <div className="hero-stat">
            <div className="hero-stat-num ember"><CountUp value={summary?.anomaly_count} /></div>
            <div className="hero-stat-label">anomalies flagged</div>
          </div>
        </div>

        <div className="hero-actions">
          <button className="hero-cta" onClick={onEnter}>
            <span>{loading ? 'Enter while data streams in' : 'Enter the Observatory'}</span>
            <span className="hero-cta-arrow">→</span>
          </button>
          <div className={`hero-status ${error ? 'err' : ''}`}>
            {error ? `⚠ ${error}` : loading ? <><span className="hero-spin" />{loadingSubtext}</> : '● Satellite link established'}
          </div>
        </div>
      </div>
      <div className="hero-foot">
        <span>NASA FIRMS VIIRS 375 m</span><span>GEM GOGET</span><span>World Bank GFMR</span><span>Open-Meteo</span><span>Climate TRACE</span>
      </div>
    </div>
  )
}
