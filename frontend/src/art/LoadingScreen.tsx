import { useEffect, useRef } from 'react'
import { FigureArt } from './FigureArt'
import { useSvgId } from './hooks'
import { Fill, Line } from './Paint'
import { C } from './palette'
import { brushEdge, curl, dab, round, streaks } from './paths'
import { Wall } from './Surfaces'

const W = 260
const H = 214
const GROUND = 168
const WAVES = Array.from({ length: 7 }, (_, i) => curl(12 + i * 34, GROUND + 9, 34, 24)).join('')
const BLOCK = dab(12, 6, 236, GROUND, 5, 19, 26)
const START = -10
const END = W + 24

/** Outline, one slow stroke of paint, a rest, then the paint fades and it starts again. */
const PAINT = 2600
const REST = 1300
const FADE = 900

const calm = () => typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches

function Scene({ paint }: { paint: boolean }) {
  return (
    <>
      {paint ? (
        <>
          <Fill d={BLOCK} fill={C.sea} />
          <Line d={streaks(22, 14, 214, GROUND - 16, 26, 21, 30, 110)} stroke={C.seaL} strokeWidth={8} opacity={0.32} />
          <Line d={streaks(22, 14, 214, GROUND - 16, 20, 24, 30, 110)} stroke={C.seaD} strokeWidth={7} opacity={0.3} />
        </>
      ) : (
        <Fill d={BLOCK} fill={C.plasterHi} stroke={C.sin} strokeWidth={1.2} />
      )}
      <g transform={`translate(122,${GROUND - 100 * 1.4 - 1}) scale(1.4)`}>
        <FigureArt shape="stretch" paint={paint} />
      </g>
      {paint ? (
        <>
          <Fill d={WAVES} fill={C.sea} />
          <Line d={`M12,${GROUND + 34}H250`} stroke={C.ochre} strokeWidth={4} />
        </>
      ) : (
        <Line d={`${WAVES}M12,${GROUND + 34}H250`} stroke={C.sin} strokeWidth={1.2} />
      )}
    </>
  )
}

export interface LoadingScreenProps {
  message?: string
  /** Use after a few seconds without an answer: the free server is waking up. */
  slow?: boolean
  className?: string
}

export function LoadingScreen({ message = 'Loading', slow = false, className = '' }: LoadingScreenProps) {
  const id = useSvgId()
  const edge = useRef<SVGPathElement>(null)
  const paint = useRef<SVGGElement>(null)

  useEffect(() => {
    if (calm()) return
    let frame = 0
    let start: number | undefined
    const step = (now: number) => {
      start ??= now
      const t = (now - start) % (PAINT + REST + FADE)
      const share = Math.min(1, t / PAINT)
      const eased = share < 0.5 ? 2 * share * share : 1 - (-2 * share + 2) ** 2 / 2
      edge.current?.setAttribute('transform', `translate(${round(START + (END - START) * eased)},0)`)
      paint.current?.setAttribute('opacity', `${round(Math.min(1, (PAINT + REST + FADE - t) / FADE) * 100) / 100}`)
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <Wall className={`art-loading ${className}`}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{ display: 'block', maxWidth: '100%' }}>
        <Scene paint={false} />
        <clipPath id={id}>
          <path ref={edge} d={brushEdge(H, 88)} transform={'translate(152,0)'} />
        </clipPath>
        <g ref={paint} clipPath={`url(#${id})`}>
          <Scene paint />
        </g>
      </svg>
      <p role="status">{slow ? 'Waking up the server. This can take about a minute.' : message}</p>
    </Wall>
  )
}
