import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import { FigureArt, type FigureLook } from './FigureArt'
import { friezeLayout, wordsFor, type FriezeDay, type FriezeLayout, type FriezeVariant, type Slot, type When } from './friezeLayout'
import { useSize, useSvgId } from './hooks'
import { Bird, Carnation } from './motifs'
import { Band, CrossStitch, Line, Needle, Satin } from './Paint'
import { C, T } from './palette'
import { cached, curve, line, round, threadEdge, type Point } from './paths'
import { poseShape, type Hair } from './poses'
import { chart, lay } from './stitch'

/** Everything about the ship depends on its width only. The deck is at y = 156. */
const shipParts = cached((W: number) => {
  const R = W - 390
  const deck = 156
  const rim = curve([[4, deck - 24], [16, deck - 6], [40, deck], [195 + R / 2, deck + 2], [350 + R, deck], [374 + R, deck - 10], [386 + R, deck - 34]], false, 5)
  const hull = [...rim, ...curve([[384 + R, deck - 12], [366 + R, deck + 22], [330 + R, deck + 38], [195 + R / 2, deck + 42], [66, deck + 38], [28, deck + 24], [8, deck - 2]], false, 5)]
  const along = (o: number) => line(curve([[9, deck - 15 + o], [40, deck + 3 + o], [195 + R / 2, deck + 6 + o], [350 + R, deck + 3 + o], [377 + R, deck - 9 + o]], false, 6), false)
  const n = Math.round((W - 60) / 22)
  const crosses = Array.from({ length: n }, (_, i) => {
    const x = 30 + ((W - 60) * (i + 0.5)) / n
    return chart(['#.#', '.#.', '#.#'], 2.7, round(x - 4), round(deck + 4 + 1.6 * Math.sin((Math.PI * x) / W)))['#']
  })
  return {
    hull: lay(hull, 0, 1.9, 24),
    gold: along(4),
    blue: along(17),
    crosses: { under: crosses.map((c) => c.under).join(''), over: crosses.map((c) => c.over).join(''), dots: '' },
  }
})

const crest = (x: number): Point[] => curve([[x, 11], [x + 8, 2], [x + 18, 0], [x + 24, 5], [x + 19, 8], [x + 24, 12], [x + 33, 11], [x + 33, 17], [x, 17]], true, 3)
const waves = cached(() => [lay(crest(0), 20), lay(crest(32), 20)])

function Ship({ W }: { W: number }) {
  const id = useSvgId()
  const s = shipParts(W)
  return (
    <>
      <Satin laid={s.hull} colour={T.brown} thread={1.4} edge={null} />
      <Band d={s.gold} colour={T.gold} width={9} />
      <Band d={s.blue} colour={T.blue} width={8.5} />
      <CrossStitch crosses={s.crosses} colour={T.red} cell={2.7} />
      <path d={s.hull.shape} fill="none" stroke={C.ink} strokeWidth={1.4} strokeDasharray="5 .5" />
      <pattern id={id} width={64} height={18} patternUnits="userSpaceOnUse" patternTransform="translate(0,190)">
        {[-64, 0].flatMap((x) => waves().map((w, i) => <g key={`${x}${i}`} transform={`translate(${x},0)`}><Satin laid={w} colour={i ? T.night : T.blue} edge={null} /></g>))}
      </pattern>
      <rect y={190} width={W} height={17} fill={`url(#${id})`} />
    </>
  )
}

const sailShape = (x: number, w: number): Point[] => curve([[x + 5, 18], [x + w * 0.6, 52], [x + w, 116], [x + w * 0.82, 121], [x + 5, 116]], true, 5)
const sail = cached((x: number, w: number) => ({ cloth: lay(sailShape(x, w), 78, 1.7, 15), rows: Array.from({ length: 5 }, (_, i) => `M${x + 7} ${32 + i * 17}h${round(w * (0.16 + i * 0.15))}`).join('') }))

/** Mast, flag and sail behind the crew. The sail is sewn when today is done. */
function Sail({ layout: { W, slots }, sewn }: { layout: FriezeLayout; sewn?: boolean }) {
  if (slots.length !== 3) return null
  const x = round(slots[1].x + slots[1].w * 0.79)
  const { cloth, rows } = sail(x, round(Math.min(96, W * 0.22)))
  if (sewn) {
    return (
      <>
        <Satin laid={cloth} colour={T.cream} thread={1.2} edge={T.blue[1]} edgeWidth={1.5} />
        <Line d={rows} stroke={T.blue[2]} strokeWidth={1.8} strokeDasharray="5 2" />
      </>
    )
  }
  const flag = lay([[x, 10], [x - 26, 2], [x - 20, 10], [x - 28, 18], [x, 21]], 6, 1.7)
  return (
    <>
      <Line d={cloth.shape + rows} stroke="#8595B2" strokeWidth={1.2} strokeDasharray="4 3" />
      <Line d={`M${x + 1} 10L${x + 3} 158`} stroke="#9A7C55" strokeWidth={2.4} strokeDasharray="5 1" />
      <Satin laid={flag} colour={T.red} />
    </>
  )
}

const BORDER = ['#.o.', '.#.#']

/** True when a flower fits between two people. */
function hasRoom(a: Slot, b: Slot) {
  const reach = ({ figure, x, w }: Slot, side: 'left' | 'right') => (figure ? figure.x + poseShape(figure.shape).box[side] * figure.scale : x + w / 2)
  return b.x - reach(a, 'right') > 17 && reach(b, 'left') - b.x > 17
}

/** All that does not change with the days: ship and sea, or grass and a border. Wide pictures get birds and flowers. */
const Scenery = memo(function Scenery({ layout, variant }: { layout: FriezeLayout; variant: FriezeVariant }) {
  const { W, H, feet, slots, when } = layout
  if (variant === 'today') {
    return (
      <>
        {W > 560 && (
          <>
            <g transform={`translate(${round(W * 0.26)},34) scale(.8)`}><Bird /></g>
            {(slots.at(-1)?.figure?.height ?? 0) < 100 && <g transform={`translate(${round(W * 0.9)},30) scale(-.7,.7)`}><Bird /></g>}
          </>
        )}
        <Sail layout={layout} />
        <Ship W={W} />
      </>
    )
  }
  const cell = 3.42
  const border = chart(BORDER.map((r) => r.repeat(Math.ceil(W / cell / 4))), cell, 0, H - 9)
  return (
    <>
      {W > 560 && slots.map((slot, i) => i > 0 && hasRoom(slots[i - 1], slot) && (
        <g key={i} transform={`translate(${round(slot.x)},${feet - 27}) scale(.95)`}><Carnation /></g>
      ))}
      {W > 560 && slots.map((slot, i) => when[i] !== 'today' && slot.figure && slot.figure.height < 62 && (
        <g key={i} transform={`translate(${round(slot.x + slot.w / 2)},34) scale(${i % 2 ? -0.62 : 0.62},.62)`}><Bird /></g>
      ))}
      <Band d={`M0 ${feet + 4}H${W}`} colour={T.green} width={7} />
      <CrossStitch crosses={border['#']} colour={T.blue} cell={cell} />
      <CrossStitch crosses={border.o} colour={T.red} cell={cell} />
    </>
  )
})

function Person({ layout, index, hair, look }: { layout: FriezeLayout; index: number; hair?: Hair; look: FigureLook }) {
  const { shape, x, scale } = layout.slots[index].figure!
  const y = layout.feet + 3 - poseShape(shape).box.bottom * scale
  return (
    <g transform={`translate(${round(x)},${round(y)}) scale(${scale.toFixed(3)})`}>
      <FigureArt shape={shape} hair={hair} look={look} scale={scale * layout.k} />
    </g>
  )
}

/** What lies under the needlework. Today is drawn first and then sewn on top. */
const lookOf = (day: FriezeDay, when: When): FigureLook => (day.state === 'missed' ? 'unpicked' : when === 'past' ? 'sewn' : 'plan')

/** The needle rests on the body, below the face. */
function needleY({ slots, feet }: FriezeLayout, index: number) {
  const figure = slots[index].figure
  if (!figure) return feet - 40
  const { box, head } = poseShape(figure.shape)
  const upright = box.bottom - box.top > box.right - box.left
  return round(feet - (box.bottom - (upright ? head[1] + 20 : head[1] + 8)) * figure.scale)
}

/** Sews from the old edge to the new one when a day becomes done. */
function useSewing(edge: number, W: number) {
  const cloth = useRef<SVGPathElement>(null)
  const before = useRef({ edge, W })
  useLayoutEffect(() => {
    const from = before.current
    before.current = { edge, W }
    if (from.W !== W || edge <= from.edge) return
    if (typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const move = (x: number) => cloth.current?.setAttribute('transform', `translate(${round(x)},0)`)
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
  return cloth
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

/** On a narrow ship the names share the room by need, so large text wraps to a new line instead of overlapping. */
const dayWidth = (share: number, byNeed: boolean) => (byNeed ? { flex: `${round(share * 100)} 1 auto` } : { width: `${(share * 100).toFixed(3)}%` })

/** The days of a person as needlework. 'today' is the crew of a ship. What happened is sewn, today is sewn up to the needle, and what comes is only drawn. */
export function Frieze({ days, variant, label = variant === 'week' ? 'This week' : 'Yesterday, today and tomorrow', hideLabels, onSelectDay, selected, className = '' }: FriezeProps) {
  const id = useSvgId()
  const [ref, { width }] = useSize<HTMLDivElement>(390, 206)
  const key = JSON.stringify(days.map((d) => [d.pose, d.state, d.isToday, d.hair]))
  // oxlint-disable-next-line react/exhaustive-deps -- key holds every part of days that changes the picture
  const layout = useMemo(() => friezeLayout(days, variant, width), [key, variant, width])
  const { W, H, edge, when, slots } = layout
  const middle = when.indexOf('today')
  const open = middle >= 0 && days[middle].state !== 'done' && days[middle].state !== 'missed'
  const cloth = useSewing(edge, W)
  const move = `translate(${round(edge)},0)`
  const text = `${label}: ${days.map((d) => `${d.label}, ${wordsFor(d).toLowerCase()}`).join('; ')}`

  return (
    <div className={`art-frieze ${className}`}>
      <div ref={ref}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }} {...(hideLabels ? { role: 'img', 'aria-label': text } : { 'aria-hidden': true })}>
          <Scenery layout={layout} variant={variant} />
          {slots.map(({ figure }, i) => figure && <Person key={i} layout={layout} index={i} hair={days[i].hair} look={lookOf(days[i], when[i])} />)}
          {middle >= 0 && (
            <>
              <clipPath id={id}>
                <path ref={cloth} d={threadEdge(H, 100)} transform={move} />
              </clipPath>
              <g clipPath={`url(#${id})`}>
                {variant === 'today' && <Sail layout={layout} sewn />}
                {slots[middle].figure && days[middle].state !== 'missed' && <Person layout={layout} index={middle} hair={days[middle].hair} look="sewn" />}
              </g>
            </>
          )}
          {open && (
            <g transform={`translate(${round(edge + 3)},${needleY(layout, middle)}) scale(${variant === 'today' ? 1 : 0.6})`}>
              <Needle thread={T.red[1]} />
            </g>
          )}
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
              <li key={i} className={when[i] === 'today' ? 'is-today' : undefined} aria-current={when[i] === 'today' ? 'date' : undefined} style={dayWidth(slots[i].w / W, variant === 'today' && width < 560)}>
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
