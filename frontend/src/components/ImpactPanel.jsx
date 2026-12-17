import { useMemo, useState } from 'react'
import CountUp from './CountUp'

// Approximate equivalence factors (t CO₂ each).
// US EPA Greenhouse Gas Equivalencies; flight per ICAO-style economy estimate.
const EQUIV = [
  { key: 'cars',    t: 4.6,   label: 'cars driven for a year',             icon: 'M5 16h14M6 16l1.5-5h9L18 16M7 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z' },
  { key: 'homes',   t: 7.5,   label: 'homes’ energy use for a year',       icon: 'M4 11l8-6 8 6M6 10v9h12v-9M10 19v-5h4v5' },
  { key: 'flights', t: 0.6,   label: 'London → New York economy seats',     icon: 'M2 16l20-6-3-2-7 2-5-5-2 1 3 5-4 1-2-2-1 1 2 3z' },
  { key: 'trees',   t: 0.06,  label: 'tree seedlings grown for 10 years',  icon: 'M12 3l5 7h-3l4 6h-5v5h-2v-5H6l4-6H7z' },
]

const PRICES = [
  { key: 'eu',   label: 'EU ETS',            unit: '€', value: 80,  note: 'indicative allowance price' },
  { key: 'scc',  label: 'US social cost',    unit: '$', value: 190, note: 'EPA 2023 central estimate' },
  { key: 'cust', label: 'Custom',            unit: '$', value: 50,  note: 'drag to set' },
]

// Backend values: V_gas × 38 MJ/scm ÷ 1055 × $3.5/MMBtu  →  $0.12607 per scm
const USD_PER_SCM = (38 / 1055) * 3.5

const compact = (n) =>
  n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : `${Math.round(n)}`

export default function ImpactPanel({ summary, flares, days, onFocusCountry, activeCountry }) {
  const [priceKey, setPriceKey] = useState('eu')
  const [custom, setCustom] = useState(50)

  const m = useMemo(() => {
    const feats = flares?.features || []
    const windowT = feats.reduce((a, f) => a + (f.properties?.co2_eq_t || 0), 0)
    const gasUsd = feats.reduce((a, f) => a + (f.properties?.gas_value_usd || 0), 0)
    const annualT = windowT * (365 / Math.max(1, days))
    const scm = gasUsd / USD_PER_SCM
    const gwh = (scm * 38) / 3.6e6

    const byCountry = new Map()
    let routineT = 0
    for (const f of feats) {
      const p = f.properties || {}
      const c = p.country || 'Unattributed'
      byCountry.set(c, (byCountry.get(c) || 0) + (p.co2_eq_t || 0))
      if (p.flaring_type && !/transient/i.test(p.flaring_type)) routineT += p.co2_eq_t || 0
    }
    const countries = [...byCountry.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, t]) => ({ name, t, share: windowT ? (t / windowT) * 100 : 0 }))

    return {
      windowT, annualT, gasUsd, scm, gwh, countries,
      routineShare: windowT ? (routineT / windowT) * 100 : 0,
      sites: feats.length,
    }
  }, [flares, days])

  const price = PRICES.find(p => p.key === priceKey)
  const priceValue = priceKey === 'cust' ? custom : price.value
  const annualCost = m.annualT * priceValue
  const windowCost = m.windowT * priceValue
  const topShare = m.countries[0]?.t || 1

  if (!summary && !m.sites) return <div className="impact-empty">Waiting for satellite data…</div>

  return (
    <div className="impact">
      {/* Headline */}
      <div className="impact-hero">
        <div className="impact-hero-label">Annualised run-rate · {activeCountry === 'all' ? 'all regions' : activeCountry}</div>
        <div className="impact-hero-num">
          <CountUp value={m.annualT / 1000} decimals={0} /><small>kt CO₂e / yr</small>
        </div>
        <div className="impact-hero-sub">
          from <b>{(m.windowT / 1000).toFixed(2)} kt</b> detected across {m.sites.toLocaleString()} sites in {days} days
        </div>
      </div>

      {/* Equivalents */}
      <div className="d-card">
        <div className="d-card-title">A year at this rate is roughly</div>
        <div className="impact-equiv">
          {EQUIV.map(e => (
            <div key={e.key} className="impact-eq">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={e.icon} /></svg>
              <div>
                <b><CountUp value={m.annualT / e.t} format={compact} /></b>
                <span>{e.label}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Carbon cost */}
      <div className="d-card">
        <div className="d-card-title">Carbon cost exposure</div>
        <div className="impact-seg">
          {PRICES.map(p => (
            <button key={p.key} className={priceKey === p.key ? 'on' : ''} onClick={() => setPriceKey(p.key)}>{p.label}</button>
          ))}
        </div>
        {priceKey === 'cust' && (
          <input
            className="impact-slider" type="range" min={0} max={300} step={5} value={custom}
            onChange={e => setCustom(Number(e.target.value))} aria-label="Custom carbon price"
          />
        )}
        <div className="impact-cost">
          <div>
            <em>Per year</em>
            <b className="ember">{price.unit}{compact(annualCost)}</b>
          </div>
          <div>
            <em>This window</em>
            <b>{price.unit}{compact(windowCost)}</b>
          </div>
          <div>
            <em>Price</em>
            <b>{price.unit}{priceValue}/t</b>
          </div>
        </div>
        <div className="impact-note">{price.note}. Illustrative only. Ask PyraCopilot for CBAM / CORSIA calculations.</div>
      </div>

      {/* Wasted energy */}
      <div className="d-card impact-energy">
        <div>
          <em>Gas burned in window</em>
          <b>{compact(m.scm)} m³</b>
        </div>
        <div>
          <em>Thermal energy</em>
          <b className="gold">{m.gwh.toFixed(1)} GWh</b>
        </div>
        <div>
          <em>Routine / persistent share</em>
          <b>{m.routineShare.toFixed(0)}%</b>
          {m.routineShare < 0.5 && <small className="impact-mini">all transient this window</small>}
        </div>
      </div>

      {/* Where it comes from */}
      <div className="d-card">
        <div className="d-card-title">Where it comes from · click to focus</div>
        <div className="impact-bars">
          {m.countries.map(c => (
            <button key={c.name} className="impact-bar" onClick={() => onFocusCountry?.(c.name)}>
              <span className="impact-bar-name">{c.name}</span>
              <span className="impact-bar-track"><span style={{ width: `${(c.t / topShare) * 100}%` }} /></span>
              <span className="impact-bar-val">{c.share.toFixed(1)}%</span>
            </button>
          ))}
        </div>
      </div>

      <div className="impact-method">
        Each VIIRS detection is counted as one day of flaring at its measured rate (Elvidge 2016, IPCC AR6).
        Run-rate = window total × 365 ⁄ {days}. Equivalence factors are approximate (US EPA GHG Equivalencies).
      </div>
    </div>
  )
}
