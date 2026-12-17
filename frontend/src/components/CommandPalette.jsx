import { useEffect, useMemo, useRef, useState } from 'react'

function score(text, q) {
  if (!text) return 0
  const t = text.toLowerCase()
  if (t.startsWith(q)) return 3
  if (t.split(/[\s/(),·-]+/).some(w => w.startsWith(q))) return 2
  if (t.includes(q)) return 1
  return 0
}

const GROUP_LABEL = { cmd: 'Commands', country: 'Countries', hot: 'Live hotspots', field: 'Oil & gas fields' }

export default function CommandPalette({ open, onClose, commands, flares, knownWells, onFlyTo, onFocusCountry }) {
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const listRef = useRef(null)

  useEffect(() => {
    if (open) { setQ(''); setActive(0); setTimeout(() => inputRef.current?.focus(), 30) }
  }, [open])

  // ── Search index (rebuilt only when data changes) ───────────────────────
  const index = useMemo(() => {
    const byCountry = new Map()
    for (const f of flares?.features || []) {
      const p = f.properties || {}
      if (!p.country) continue
      const [lon, lat] = f.geometry.coordinates
      const c = byCountry.get(p.country) || { n: 0, co2: 0, lon: 0, lat: 0 }
      c.n += 1; c.co2 += p.co2_eq_t || 0; c.lon += lon; c.lat += lat
      byCountry.set(p.country, c)
    }
    const countries = [...byCountry.entries()]
      .map(([name, c]) => ({
        group: 'country', id: `c:${name}`, label: name,
        sub: `${c.n.toLocaleString()} sites · ${(c.co2 / 1000).toFixed(2)} kt CO₂e`,
        lon: c.lon / c.n, lat: c.lat / c.n, weight: c.co2,
      }))
      .sort((a, b) => b.weight - a.weight)

    const hot = [...(flares?.features || [])]
      .sort((a, b) => (b.properties?.frp || 0) - (a.properties?.frp || 0))
      .slice(0, 250)
      .map((f, i) => {
        const p = f.properties || {}
        return {
          group: 'hot', id: `h:${p.id ?? i}`,
          label: p.well_name || p.landmark || p.basin || 'Unattributed flare',
          sub: `${p.country || '—'} · ${p.frp?.toFixed?.(1) ?? '—'} MW · ${p.date || ''}${p.is_anomaly ? ' · anomaly' : ''}`,
          lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], props: p,
        }
      })

    const fields = (knownWells?.features || []).map((f, i) => {
      const p = f.properties || {}
      return {
        group: 'field', id: `f:${p.id ?? i}`, label: p.name || 'Unnamed field',
        sub: `${p.is_offshore ? 'Offshore' : 'Onshore'} · ${p.company || 'Unknown operator'} · ${p.country || ''}`,
        lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
      }
    })
    return { countries, hot, fields }
  }, [flares, knownWells])

  // ── Results ─────────────────────────────────────────────────────────────
  const results = useMemo(() => {
    const query = q.trim().toLowerCase()
    const cmds = commands.map(c => ({ ...c, group: 'cmd', id: `k:${c.id}` }))
    if (!query) return [...cmds, ...index.countries.slice(0, 6)]

    const rank = (items, limit, min = 1) => items
      .map(it => ({ it, s: Math.max(score(it.label, query), score(it.sub, query) * 0.5, score(it.keywords, query)) }))
      .filter(x => x.s >= min * 0.5)
      .sort((a, b) => b.s - a.s)
      .slice(0, limit)
      .map(x => x.it)

    return [
      ...rank(cmds, 6),
      ...rank(index.countries, 5),
      ...rank(index.hot, 5),
      ...(query.length >= 2 ? rank(index.fields, 8) : []),
    ]
  }, [q, commands, index])

  useEffect(() => { setActive(0) }, [q])
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const run = (item) => {
    if (!item) return
    onClose()
    if (item.group === 'cmd') return item.run()
    if (item.group === 'country') {
      onFocusCountry(item.label)
      onFlyTo(item.lon, item.lat, 3.6)
      return
    }
    onFlyTo(item.lon, item.lat, item.group === 'field' ? 9 : 8)
  }

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(results.length - 1, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, a - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); run(results[active]) }
    else if (e.key === 'Escape') { e.preventDefault(); onClose() }
  }

  if (!open) return null

  let lastGroup = null
  return (
    <div className="pal-backdrop" onMouseDown={onClose}>
      <div className="pal" role="dialog" aria-label="Command palette" onMouseDown={e => e.stopPropagation()}>
        <div className="pal-input">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input
            ref={inputRef} value={q} onChange={e => setQ(e.target.value)} onKeyDown={onKey}
            placeholder="Search countries, fields, operators, hotspots, or type a command…"
            spellCheck={false} autoComplete="off"
          />
          <kbd>Esc</kbd>
        </div>

        <div className="pal-list" ref={listRef}>
          {results.length === 0 && <div className="pal-empty">No matches for “{q}”.</div>}
          {results.map((r, i) => {
            const header = r.group !== lastGroup ? GROUP_LABEL[r.group] : null
            lastGroup = r.group
            return (
              <div key={r.id}>
                {header && <div className="pal-group">{header}</div>}
                <button
                  data-idx={i}
                  className={`pal-item g-${r.group} ${i === active ? 'on' : ''}`}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => run(r)}
                >
                  <span className="pal-ico" />
                  <span className="pal-text">
                    <span className="pal-label">{r.label}</span>
                    {r.sub && <span className="pal-sub">{r.sub}</span>}
                  </span>
                  {r.keys && <span className="pal-keys">{r.keys.map(k => <kbd key={k}>{k}</kbd>)}</span>}
                </button>
              </div>
            )
          })}
        </div>

        <div className="pal-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
          <span><kbd>Enter</kbd> select</span>
          <span><kbd>Ctrl</kbd><kbd>K</kbd> open anywhere</span>
          <span className="pal-count">{(knownWells?.features?.length || 0).toLocaleString()} fields · {(flares?.features?.length || 0).toLocaleString()} live sites indexed</span>
        </div>
      </div>
    </div>
  )
}
