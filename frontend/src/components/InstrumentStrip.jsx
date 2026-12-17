import { useMemo } from 'react'
import CountUp from './CountUp'

function trendOf(series) {
  if (!series || series.length < 2) return null
  const last = series[series.length - 1]
  const prior = series.slice(0, -1)
  const avg = prior.reduce((a, b) => a + b, 0) / prior.length
  if (!avg) return null
  return ((last - avg) / avg) * 100
}

function Spark({ series, tone }) {
  if (!series || series.length < 2) return null
  const w = 84, h = 28
  const min = Math.min(...series), max = Math.max(...series)
  const span = max - min || 1
  const pts = series.map((v, i) => [
    (i / (series.length - 1)) * w,
    h - 3 - ((v - min) / span) * (h - 6),
  ])
  const line = pts.map(p => p.join(',')).join(' ')
  const area = `0,${h} ${line} ${w},${h}`
  const id = `spark-${tone}`
  const last = pts[pts.length - 1]
  return (
    <svg className="ins-spark" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.35" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill={`url(#${id})`} />
      <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="2.4" fill="currentColor" />
    </svg>
  )
}

const money = (v) =>
  v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(0)}K` : `$${Math.round(v)}`

export default function InstrumentStrip({ summary, trends = [], loading, onOpen, windowDays = 1 }) {
  const cells = useMemo(() => {
    const s = summary || {}
    const flares = trends.map(t => t.flares || 0)
    const co2 = trends.map(t => t.co2_kt || 0)
    const gas = trends.map(t => t.gas_usd || 0)
    const anomalies = s.anomaly_count ?? null
    return [
      { key: 'sites', label: 'Flare sites', value: s.active_sites, tone: 'ice', series: flares, delta: trendOf(flares), target: 'intel' },
      { key: 'co2', label: `CO₂e · ${windowDays}d`, value: s.total_co2_kt, dec: 1, unit: 'kt', tone: 'ember', series: co2, delta: trendOf(co2), target: 'intel' },
      {
        key: 'anom', label: 'Anomalies', value: anomalies, tone: anomalies > 0 ? 'alert' : 'calm',
        note: anomalies > 0 ? 'Needs review' : 'All clear', target: 'alerts',
      },
      { key: 'countries', label: 'Countries', value: s.countries_affected, tone: 'ice', note: `${s.known_wells_total?.toLocaleString?.() ?? '7,110'} fields indexed`, target: 'controls' },
      { key: 'gas', label: 'Gas · daily avg', value: s.total_gas_value_usd != null ? s.total_gas_value_usd / Math.max(1, windowDays) : null, unit: '/day', tone: 'gold', series: gas, delta: trendOf(gas), format: money, target: 'intel' },
    ]
  }, [summary, trends, windowDays])

  return (
    <div className="ins-strip">
      {cells.map(c => (
        <button key={c.key} className={`ins-cell tone-${c.tone} ${loading && !summary ? 'is-loading' : ''}`} onClick={() => onOpen?.(c.target)}>
          <div className="ins-top">
            <span className="ins-label">{c.label}</span>
            {c.delta != null && (
              <span className={`ins-delta ${c.delta > 0 ? 'up' : 'down'}`}>
                {c.delta > 0 ? '▲' : '▼'} {Math.abs(c.delta).toFixed(1)}%
              </span>
            )}
          </div>
          <div className="ins-bottom">
            <div className="ins-value">
              <CountUp value={c.value} decimals={c.dec || 0} format={c.format} />
              {c.unit && <small>{c.unit}</small>}
            </div>
            {c.series ? <Spark series={c.series} tone={c.key} /> : <span className="ins-note">{c.note}</span>}
          </div>
        </button>
      ))}
    </div>
  )
}
