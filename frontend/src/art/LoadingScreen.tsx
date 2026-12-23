import { useEffect, useEffectEvent, useRef } from 'react'
import { FigureArt } from './FigureArt'
import { useSvgId } from './hooks'
import { Band, CrossStitch, Needle } from './Paint'
import { T } from './palette'
import { round, threadEdge } from './paths'
import { Wall } from './Surfaces'
import { chart } from './stitch'

const W = 260
const H = 214
const SCALE = 1.95
const START = 40
const END = 226
const STILL = 150
const BORDER = chart(['#.o.', '.#.#'].map((r) => r.repeat(17)), 3.42, 14, 200)

/** The jumper is sewn, rests, and then the thread fades and it starts again. */
const SEW = 2200
const REST = 700
const FADE = 500

/** When the app opens it is sewn once, and the needle goes away: together 1.65 seconds. A late frame counts as this much at most, so a slow phone still shows every stitch. */
const SEW_ONCE = 1450
const NEEDLE_OUT = 200
const LONGEST_FRAME = 50
/** Past the hands, so no stitch is missing. */
const WHOLE = W + 40

const calm = () => typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The needle dips in and out of the cloth along the body. */
const needleAt = (x: number, wave: number) => `translate(${round(x + 2)},${round(104 + 26 * Math.sin(x / 26) - 5 * Math.abs(Math.sin(wave)))})`

const Jumper = ({ look }: { look: 'plan' | 'sewn' }) => (
  <g transform={`translate(116,${190 - 99 * SCALE}) scale(${SCALE})`}>
    <FigureArt shape="jump" look={look} scale={SCALE} />
  </g>
)

export interface LoadingScreenProps {
  message?: string
  /** Use after a few seconds without an answer: the free server is waking up. */
  slow?: boolean
  /** The start of the app: sewn once and then left whole. Tells when the first picture and the finished one are on the screen. */
  opening?: { onPaint: () => void; onSewn: () => void }
  className?: string
}

export function LoadingScreen({ message = 'Loading', slow = false, opening, className = '' }: LoadingScreenProps) {
  const id = useSvgId()
  const edge = useRef<SVGPathElement>(null)
  const needle = useRef<SVGGElement>(null)
  const thread = useRef<SVGGElement>(null)

  const once = Boolean(opening)
  const still = calm()
  const onPaint = useEffectEvent(() => opening?.onPaint())
  const onSewn = useEffectEvent(() => opening?.onSewn())

  useEffect(() => {
    if (!once) return
    let frame = 0
    let last: number | undefined
    let t = still ? SEW_ONCE + NEEDLE_OUT : 0
    let finished = still
    const step = (now: number) => {
      // One frame after a change, that change is on the screen.
      if (last === undefined) {
        last = now
        frame = requestAnimationFrame((next) => {
          onPaint()
          last = next
          step(next)
        })
        return
      }
      if (finished) return onSewn()
      t += Math.min(now - last, LONGEST_FRAME)
      last = now
      finished = t >= SEW_ONCE + NEEDLE_OUT
      const x = START + (END - START) * Math.min(1, t / SEW_ONCE)
      edge.current?.setAttribute('transform', `translate(${t < SEW_ONCE ? round(x) : WHOLE},0)`)
      needle.current?.setAttribute('transform', needleAt(x, t < SEW_ONCE ? t / 90 : 0))
      needle.current?.setAttribute('opacity', `${round(Math.min(1, Math.max(0, (SEW_ONCE + NEEDLE_OUT - t) / NEEDLE_OUT)) * 100) / 100}`)
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [once, still])

  useEffect(() => {
    if (once || still) return
    let frame = 0
    let start: number | undefined
    const step = (now: number) => {
      start ??= now
      const t = (now - start) % (SEW + REST + FADE)
      const x = START + (END - START) * Math.min(1, t / SEW)
      edge.current?.setAttribute('transform', `translate(${round(x)},0)`)
      needle.current?.setAttribute('transform', needleAt(x, t < SEW ? t / 90 : 0))
      const left = `${round(Math.min(1, (SEW + REST + FADE - t) / FADE) * 100) / 100}`
      thread.current?.setAttribute('opacity', left)
      needle.current?.setAttribute('opacity', left)
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [once, still])

  const from = !once ? STILL : still ? WHOLE : START
  return (
    <Wall className={`art-loading ${className}`}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{ display: 'block', maxWidth: '100%', overflow: 'visible' }}>
        <Band d="M14 193H246" colour={T.green} width={6} />
        <CrossStitch crosses={BORDER['#']} colour={T.blue} cell={3.42} />
        <CrossStitch crosses={BORDER.o} colour={T.red} cell={3.42} />
        <Jumper look="plan" />
        <clipPath id={id}>
          <path ref={edge} d={threadEdge(H, 88)} transform={`translate(${from},0)`} />
        </clipPath>
        <g ref={thread}>
          <g clipPath={`url(#${id})`}><Jumper look="sewn" /></g>
        </g>
        <g ref={needle} transform={needleAt(from, 0)} opacity={once && still ? 0 : 1}><Needle thread={T.red[1]} /></g>
      </svg>
      <p role="status">{slow ? 'Waking up the server. This can take about a minute.' : message}</p>
    </Wall>
  )
}
