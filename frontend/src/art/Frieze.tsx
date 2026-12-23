import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import { C } from './palette'
import { FigureArt } from './FigureArt'
import { friezeLayout, wordsFor, type FriezeDay, type FriezeLayout, type FriezeVariant } from './friezeLayout'
import { useSize, useSvgId } from './hooks'
import { Fill, Line } from './Paint'
import { brushEdge, cached, curl, random, round, smooth, streaks, wornStrip, type Point } from './paths'
import type { Hair } from './poses'

function Lily({ x, y, h, lean, paint }: { x: number; y: number; h: number; lean: number; paint: boolean }) {
  const stem = `M${x},${y}Q${x},${y - h * 0.5} ${x + lean},${y - h}M${x},${y}Q${x - 3},${y - h * 0.35} ${x - lean * 0.9},${y - h * 0.66}`
  const petal = (a: number, b: number, s: number) =>
    `M${round(a)},${round(b)}c${-2 * s},${-3 * s} ${-7 * s},${-4 * s} ${-7 * s},${-9 * s}c${2 * s},${2 * s} ${4 * s},${2 * s} ${5 * s},${3 * s}c0,${-3 * s} ${s},${-6 * s} ${2 * s},${-7 * s}c${s},${s} ${2 * s},${4 * s} ${2 * s},${7 * s}c${s},${-s} ${3 * s},${-s} ${5 * s},${-3 * s}c0,${5 * s} ${-5 * s},${6 * s} ${-7 * s},${9 * s}Z`
  const flowers = petal(x + lean, y - h, 0.95) + petal(x - lean * 0.9, y - h * 0.66, 0.7)
  const leaves = `M${x},${y}q-9,-5 -11,-17q9,4 11,17q2,-13 12,-18q0,12 -12,18Z`
  if (!paint) return <Line d={stem + flowers + leaves} stroke={C.sin} strokeWidth={1.1} />
  return (
    <>
      <Line d={stem} stroke={C.leafL} strokeWidth={1.6} />
      <Fill d={leaves} fill={C.leafL} />
      <Fill d={flowers} fill={C.ochre} />
    </>
  )
}

const BIRD = 'M12,-1C9,-4 5,-4 2,-3C-1,-9 -8,-14 -17,-15C-11,-11 -8,-6 -6,-1C-11,1 -17,2 -25,1C-19,4 -15,5 -11,5C-15,8 -19,11 -21,15C-14,12 -8,8 -3,5C-3,9 -5,14 -8,18C1,15 6,9 7,3C9,2 11,1 12,-1Z'

function Swallow({ x, y, scale, turn, paint }: { x: number; y: number; scale: number; turn: number; paint: boolean }) {
  return (
    <g transform={`translate(${round(x)},${y}) rotate(${turn}) scale(${scale})`}>
      {paint ? (
        <>
          <Fill d={BIRD} fill={C.hair} />
          <Fill d="M7,3C3,5 -1,5 -6,3C-2,3 3,2 8,-1Z" fill={C.plasterHi} />
          <Fill d="M7,-3l3,1.6l-3,1.4Z" fill={C.ochre} />
        </>
      ) : (
        <Line d={BIRD} stroke={C.sin} strokeWidth={1.1 / scale} />
      )}
    </g>
  )
}

const GROUND = [
  [C.skinD, C.sin, 1],
  [C.ochre, C.ochreD, 0.62],
  [C.leafL, C.leaf, 0.3],
] as const

const groundLine = cached((W: number, y: number, h: number, amp: number, k: number, step: number, seed: number) => {
  const rr = random(seed)
  const p: Point[] = []
  for (let x = -20; x <= W + 30; x += step) p.push([x, y - amp * k * rr(0.25, 1) + h * (1 - k) * 0.55])
  return smooth(p, false, 0.2)
})

function Ground({ W, y, h, amp, seed, paint }: { W: number; y: number; h: number; amp: number; seed: number; paint: boolean }) {
  return GROUND.map(([colour, shade, k], i) => {
    const top = groundLine(W, y, h, amp, k, 22 + i * 5, seed + i * 3)
    const shape = `${top}L${W + 30},${y + h}L-20,${y + h}Z`
    return paint ? (
      <g key={i}>
        <Fill d={shape} fill={colour} />
        <Line d={top} stroke={C.plasterHi} strokeWidth={1.4} />
        <Line d={top} stroke={shade} strokeWidth={1.6} transform="translate(0,4)" />
      </g>
    ) : (
      <g key={i}>
        <Fill d={shape} fill={C.plaster} />
        <Line d={top} stroke={C.sin} strokeWidth={1.1} />
      </g>
    )
  })
}

const waveBorder = cached((W: number, band: number) => {
  let d = ''
  for (let x = -6; x < W + 10; x += band * 1.5) d += curl(x, 2.5, band * 1.5, band - 5)
  return d
})

/** Birds fly above low figures, flowers stand between days. */
function decorations(l: FriezeLayout, variant: FriezeVariant) {
  const birds: [number, number, number, number][] = []
  const flowers: [number, number, number][] = []
  if (variant === 'today') {
    birds.push([l.W * 0.35, 52, 0.95, -8], [l.W * 0.67, 64, 0.8, 10])
    flowers.push([l.W * 0.21, 74, 8], [l.W * 0.78, 66, -7])
    if (l.W > 560) {
      birds.push([l.W * 0.27, 84, 0.7, 6])
      flowers.push([l.W * 0.31, 52, -6], [l.W * 0.7, 48, 6])
    }
  } else {
    l.slots.forEach((slot, i) => {
      const room = l.H - l.band * 2 - l.rock - (slot.figure?.height ?? 0)
      if (room > 40) birds.push([slot.x + slot.w * (l.when[i] === 'today' ? 0.27 : 0.5), i % 2 ? 48 : 38, slot.w > 60 ? 0.7 : 0.58, i % 2 ? 8 : -6])
      if (i > 0 && slot.w > 90 && l.W > 560) flowers.push([slot.x, 44 + (i % 3) * 8, i % 2 ? 6 : -6])
    })
  }
  return { birds, flowers }
}

interface SceneProps {
  layout: FriezeLayout
  variant: FriezeVariant
  hairs: readonly (Hair | undefined)[]
  paint: boolean
}

const Scene = memo(function Scene({ layout: l, variant, hairs, paint }: SceneProps) {
  const { W, H, band } = l
  const ground = H - band - l.rock
  const count = Math.round((l.streaks * W) / 390)
  const { birds, flowers } = decorations(l, variant)
  const waves = waveBorder(W, band)
  return (
    <>
      {paint && (
        <>
          <rect x={-5} width={W + 10} height={H} fill={C.sea} />
          <Line d={streaks(0, band + 4, W, H - 2 * band - 8, count, l.sd, 30, 120)} stroke={C.seaL} strokeWidth={8} opacity={0.32} />
          <Line d={streaks(0, band + 4, W, H - 2 * band - 8, count, l.sd + 5, 30, 120)} stroke={C.seaD} strokeWidth={7} opacity={0.3} />
        </>
      )}
      {flowers.map(([x, h, lean]) => (
        <Lily key={x} x={Math.round(x)} y={ground + 2} h={h} lean={lean} paint={paint} />
      ))}
      {birds.map(([x, y, scale, turn]) => (
        <Swallow key={x} x={x} y={y} scale={scale} turn={turn} paint={paint} />
      ))}
      <Ground W={W} y={ground + 4} h={l.rock + 4} amp={l.rock * 0.8} seed={l.sd + 9} paint={paint} />
      {l.slots.map(({ figure }, i) =>
        figure ? (
          <g key={i} transform={`translate(${round(figure.x)},${round(ground - 100 * figure.scale + l.sink)}) scale(${figure.scale.toFixed(3)})`}>
            <FigureArt shape={figure.shape} hair={hairs[i]} paint={paint} line={variant === 'week' ? 1.45 : 1.25} />
          </g>
        ) : null,
      )}
      {paint ? (
        <>
          <rect x={-5} width={W + 10} height={band} fill={C.plasterHi} />
          <Fill d={waves} fill={C.sea} />
          <Line d={`M0,${band}H${W}`} stroke={C.ochre} strokeWidth={3} />
          <rect x={-5} y={H - band + 2} width={W + 10} height={band} fill={C.ochre} />
          <Line d={`M0,${H - band + 2}H${W}`} stroke={C.plasterHi} strokeWidth={2} />
          <Line d={`M0,${H - band / 2 + 1}H${W}`} stroke={C.sin} strokeWidth={2} />
        </>
      ) : (
        <>
          <Line d={waves} stroke={C.sin} strokeWidth={0.9} />
          <Line d={`M0,${band}H${W}M0,${H - band + 2}H${W}M0,${H - band / 2 + 1}H${W}`} stroke={C.sin} strokeWidth={1} />
        </>
      )}
    </>
  )
})

const dryStrokes = cached((H: number, band: number, seed: number) => {
  const rr = random(seed)
  let d = ''
  for (let i = 0; i < 8; i++) d += `M${round(rr(6, 14))},${round(rr(band + 5, H * 0.42))}h${round(rr(5, 22))}`
  return d
})

/** Sweeps the paint from its old edge to the new one: the only motion in the app. */
function useStroke(edge: number, W: number) {
  const brush = useRef<SVGPathElement>(null)
  const dry = useRef<SVGGElement>(null)
  const before = useRef({ edge, W })
  useLayoutEffect(() => {
    const from = before.current
    before.current = { edge, W }
    if (from.W !== W || edge <= from.edge) return
    if (typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const move = (x: number) => {
      for (const el of [brush.current, dry.current]) el?.setAttribute('transform', `translate(${round(x)},0)`)
    }
    const start = performance.now()
    let frame = 0
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 750))
      move(from.edge + (edge - from.edge) * (1 - (1 - t) ** 3))
      if (t < 1) frame = requestAnimationFrame(step)
    }
    move(from.edge)
    frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame)
      move(edge)
    }
  }, [edge, W])
  return { brush, dry }
}

export interface FriezeProps {
  /** 'today': yesterday, today, tomorrow. 'week': up to 7 days. */
  days: readonly FriezeDay[]
  variant: FriezeVariant
  /** Name of the list for screen readers. */
  label?: string
  /** Hide the day names under the picture. The picture then gets a full text label. */
  hideLabels?: boolean
  /** Makes each day a button that also covers its part of the picture. */
  onSelectDay?: (index: number) => void
  /** Index of the chosen day. */
  selected?: number
  className?: string
}

/** The painted wall of days. Paint covers what has happened; the rest is still an outline. */
export function Frieze({ days, variant, label = variant === 'week' ? 'This week' : 'Yesterday, today and tomorrow', hideLabels, onSelectDay, selected, className = '' }: FriezeProps) {
  const id = useSvgId()
  const [ref, { width }] = useSize<HTMLDivElement>(390, 206)
  const key = JSON.stringify(days.map((d) => [d.pose, d.state, d.isToday, d.hair]))
  // oxlint-disable-next-line react/exhaustive-deps -- key holds every part of days that changes the picture
  const layout = useMemo(() => friezeLayout(days, variant, width), [key, variant, width])
  // oxlint-disable-next-line react/exhaustive-deps
  const hairs = useMemo(() => days.map((d) => d.hair), [key])
  const { W, H, band, sd, edge, when, slots } = layout
  const { brush, dry } = useStroke(edge, W)
  const move = `translate(${round(edge)},0)`
  const bothSides = edge > 0 && edge < W
  const text = `${label}: ${days.map((d) => `${d.label}, ${wordsFor(d).toLowerCase()}`).join('; ')}`

  return (
    <div className={`art-frieze ${className}`}>
      <div ref={ref}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }} {...(hideLabels ? { role: 'img', 'aria-label': text } : { 'aria-hidden': true })}>
          <rect width={W} height={H} fill={C.plasterHi} opacity={0.75} />
          <Scene layout={layout} variant={variant} hairs={hairs} paint={false} />
          {bothSides && (
            <g ref={dry} transform={move}>
              <Line d={dryStrokes(H, band, sd + 99)} stroke={C.sea} strokeWidth={1.6} opacity={0.7} />
            </g>
          )}
          <clipPath id={id}>
            <path ref={brush} d={brushEdge(H, sd + 77)} transform={move} />
          </clipPath>
          <g clipPath={`url(#${id})`}>
            <Scene layout={layout} variant={variant} hairs={hairs} paint />
            {days.map((day, i) => {
              if (day.state !== 'missed') return null
              const first = variant === 'today' && i === 0
              const worn = wornStrip(round(first ? -14 : slots[i].x - 2), round(slots[i].w + (first ? -2 : 3)), H, sd + 31 + i, layout.flakes)
              return (
                <g key={i}>
                  <Fill d={worn.strip} fill={C.plaster} opacity={0.62} />
                  <Fill d={worn.chips} fill={C.plaster} />
                </g>
              )
            })}
          </g>
        </svg>
      </div>
      {!hideLabels && (
        <ol className={`art-days art-days-${variant} ${width < 560 ? 'is-tight' : ''}`} aria-label={label}>
          {days.map((day, i) => {
            const words = (
              <>
                <span className="art-day-name">{day.label}</span>
                <span className="art-day-comma">, </span>
                <span className="art-day-note">{variant === 'today' ? wordsFor(day).toLowerCase() : wordsFor(day)}</span>
              </>
            )
            return (
              <li key={i} className={when[i] === 'today' ? 'is-today' : undefined} aria-current={when[i] === 'today' ? 'date' : undefined} style={{ width: `${((slots[i].w / W) * 100).toFixed(3)}%` }}>
                {onSelectDay ? (
                  <button type="button" aria-label={`${day.label}, ${wordsFor(day)}`} aria-pressed={selected === i} onClick={() => onSelectDay(i)} style={{ paddingTop: (H * width) / W, marginTop: (-H * width) / W }}>
                    {words}
                  </button>
                ) : (
                  words
                )}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
