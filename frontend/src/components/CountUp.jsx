import { useEffect, useRef, useState } from 'react'

// Eased count-up that animates from the previous value to the new one.
export default function CountUp({ value, decimals = 0, duration = 1400, format }) {
  const [n, setN] = useState(0)
  const from = useRef(0)

  useEffect(() => {
    if (value == null || isNaN(value)) return
    let raf
    const start = from.current
    const t0 = performance.now()
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / duration)
      const eased = 1 - Math.pow(1 - p, 4)
      const v = start + (value - start) * eased
      setN(v)
      from.current = v
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])

  if (value == null || isNaN(value)) return <span>—</span>
  if (format) return <span>{format(n)}</span>
  return (
    <span>
      {n.toLocaleString('en-US', { maximumFractionDigits: decimals, minimumFractionDigits: decimals })}
    </span>
  )
}
