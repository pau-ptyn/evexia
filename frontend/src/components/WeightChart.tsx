import { useState } from 'react'
import type { WeighInPage } from '../api/types'
import { PALETTE } from '../art'
import { useSize } from '../art/hooks'
import { addDays, shortDate, weekTitle } from '../lib/dates'
import { kg } from '../lib/numbers'

const HEIGHT = 230
const PAD = { left: 40, right: 16, top: 22, bottom: 28 }
const DAY = 86_400_000
const at = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY

/** Weekly averages as the line, single weigh-ins as small dots. The goal is a dashed line. */
export function WeightChart({ data, goal }: { data: WeighInPage; goal: number | null }) {
  const [box, { width }] = useSize<HTMLDivElement>(350, HEIGHT)
  const [near, setNear] = useState<number | null>(null)
  const { items, weekly } = data
  // Each average sits in the middle of its week, and never outside the weigh-ins.
  const first = at(items[0].date)
  const last = Math.max(at(items[items.length - 1].date), first + 6)
  const weeks = weekly.map((w) => ({ ...w, day: Math.min(last, Math.max(first, at(addDays(w.monday, 3)))) }))
  const all = [...items.map((i) => i.kg), ...(goal ? [goal] : [])]
  const step = [0.5, 1, 2, 5, 10, 20, 50].find((s) => (Math.max(...all) - Math.min(...all)) / s <= 4) ?? 100
  const low = Math.floor(Math.min(...all) / step) * step
  const high = Math.max(Math.ceil(Math.max(...all) / step) * step, low + step)
  const x = (day: number) => PAD.left + ((day - first) / (last - first)) * (width - PAD.left - PAD.right)
  const y = (n: number) => PAD.top + ((high - n) / (high - low)) * (HEIGHT - PAD.top - PAD.bottom)
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step)
  const line = weeks.map((w, i) => `${i ? 'L' : 'M'}${x(w.day).toFixed(1)},${y(w.average_kg).toFixed(1)}`).join('')
  const end = weeks[weeks.length - 1]
  const shown = near === null ? null : items[near]
  const goalText = goal ? `Goal ${goal} kg` : ''

  const find = (clientX: number, left: number) => {
    const day = first + ((clientX - left - PAD.left) / (width - PAD.left - PAD.right)) * (last - first)
    let best = 0
    items.forEach((item, i) => {
      if (Math.abs(at(item.date) - day) < Math.abs(at(items[best].date) - day)) best = i
    })
    setNear(best)
  }

  return (
    <figure className="chart">
      <figcaption>
        <b>Weight, in kg</b>
        <span className="soft"><i className="key-line" /> weekly average <i className="key-dot" /> one weigh-in</span>
      </figcaption>
      <div ref={box} className="chart-box" onPointerMove={(e) => find(e.clientX, e.currentTarget.getBoundingClientRect().left)} onPointerLeave={() => setNear(null)}>
        <svg width="100%" height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={`Weight from ${shortDate(items[0].date)} to ${shortDate(items[items.length - 1].date)}. The last weekly average is ${kg(end.average_kg)} kg. ${goalText}`}>
          {ticks.map((t) => (
            <g key={t}>
              <path d={`M${PAD.left},${y(t)}H${width - PAD.right}`} stroke={PALETTE.plasterLo} />
              <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end">{step < 1 ? t.toFixed(1) : t}</text>
            </g>
          ))}
          <text x={PAD.left} y={HEIGHT - 6}>{shortDate(items[0].date)}</text>
          <text x={width - PAD.right} y={HEIGHT - 6} textAnchor="end">{shortDate(addDays('1970-01-01', last))}</text>
          {goal && (
            <>
              <path d={`M${PAD.left},${y(goal)}H${width - PAD.right}`} stroke={PALETTE.inkSoft} strokeWidth={1.5} strokeDasharray="6 4" />
              <text x={width - PAD.right} y={y(goal) + (goal === high ? 15 : -6)} textAnchor="end" stroke={PALETTE.plaster} strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">{goalText}</text>
            </>
          )}
          {items.map((i) => <circle key={i.date} cx={x(at(i.date))} cy={y(i.kg)} r={3} fill={PALETTE.sky} stroke={PALETTE.seaL} />)}
          <path d={line} fill="none" stroke={PALETTE.sea} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
          {weeks.map((w) => <circle key={w.monday} cx={x(w.day)} cy={y(w.average_kg)} r={5} fill={PALETTE.sea} stroke={PALETTE.plaster} strokeWidth={2} />)}
          {shown && (
            <>
              <path d={`M${x(at(shown.date))},${PAD.top}V${HEIGHT - PAD.bottom}`} stroke={PALETTE.inkSoft} />
              <circle cx={x(at(shown.date))} cy={y(shown.kg)} r={5} fill={PALETTE.ochre} stroke={PALETTE.ink} strokeWidth={1.5} />
            </>
          )}
        </svg>
        {shown && (
          <p className="chart-tip" style={{ left: Math.min(Math.max(x(at(shown.date)), 60), width - 60) }}>
            {shortDate(shown.date)}: <b>{kg(shown.kg)} kg</b>
          </p>
        )}
      </div>
      <details>
        <summary>See the numbers</summary>
        <div className="numbers">
          <table>
            <caption>Weekly averages</caption>
            <thead><tr><th scope="col">Week</th><th scope="col">Average</th><th scope="col">Weigh-ins</th></tr></thead>
            <tbody>{[...weekly].reverse().map((w) => <tr key={w.monday}><td>{weekTitle(w.monday)}</td><td>{kg(w.average_kg)} kg</td><td>{w.count}</td></tr>)}</tbody>
          </table>
          <table>
            <caption>Weigh-ins</caption>
            <thead><tr><th scope="col">Day</th><th scope="col">Weight</th></tr></thead>
            <tbody>{[...items].reverse().map((i) => <tr key={i.date}><td>{shortDate(i.date)}</td><td>{kg(i.kg)} kg</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}
