import type { ReactNode } from 'react'
import './activity.css'
import { Figure, type FigureProps } from './Figure'
import { useSize, useSvgId } from './hooks'
import { CrossStitch, Line, Needle, Satin } from './Paint'
import { C, PALE, T } from './palette'
import { cached, clamp, curve, line, patchShape, place, type Point } from './paths'
import { blanketTicks, chart, lay, LOOSE } from './stitch'

/** Sole and heel of one shoe that walks to the right, drawn 17 long and sewn a little smaller, so that it fits in one PACE. */
const SOLE: Point[] = [[-1.2, -2], [2.4, -3.6], [6.6, -3.3], [8.8, -0.8], [7.4, 2], [3, 2.7], [-0.9, 1.7]]
const HEEL: Point[] = [[-4, -2.1], [-6.6, -2.4], [-8.2, 0], [-6.6, 2.2], [-4, 1.9]]
const footprint = cached((x: number, y: number, side: 1 | -1) =>
  [SOLE, HEEL].map((part, i) => lay(curve(place(part.map(([a, b]): Point => [a, b * side]), x, y, 0.87, side * 5), true, 3), 90, 1.3, 13, i + 3)),
)

/** Every footprint is the same number of steps, so the path shows no goal and is never "full". */
const STEPS_EACH = 250
/** A day longer than 40,000 steps does not make the drawing taller. */
const MOST = 160
const PACE = 15.5
const ROW = 34
/** Room at both sides, where the path turns. */
const TURN = 16

/** A path of stitched footprints that gets longer with real steps and turns back at the edge. Show the number as text next to it. */
export function StepThread({ steps }: { steps: number }) {
  const id = useSvgId()
  const [ref, { width: w }] = useSize<HTMLDivElement>(350, ROW)
  const real = steps > 0
  const prints = real ? Math.min(MOST, Math.ceil(steps / STEPS_EACH)) : 0
  // An even number, so every row starts with the same foot.
  const inRow = clamp(Math.floor((w - TURN * 2) / (PACE * 2)) * 2, 2, 40)
  const rows = Math.max(1, Math.ceil(prints / inRow))
  const long = inRow * PACE
  const h = rows * ROW + 8
  return (
    <div ref={ref} className="art-steps" aria-hidden="true">
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        <defs>
          <pattern id={id} width={PACE * 2} height={ROW} patternUnits="userSpaceOnUse">
            {footprint(7.5, 10, 1).map((part, i) => <Satin key={i} laid={part} colour={T.blue} thread={0.9} edgeWidth={0.6} />)}
            {footprint(23, 24, -1).map((part, i) => <Satin key={i} laid={part} colour={T.red} thread={0.9} edgeWidth={0.6} />)}
          </pattern>
        </defs>
        {Array.from({ length: rows }, (_, row) => {
          const here = Math.min(inRow, prints - row * inRow)
          const end = here * PACE
          const last = row === rows - 1
          return (
            // Every second row walks back.
            <g key={row} transform={row % 2 ? `translate(${TURN + long},${row * ROW + 4}) scale(-1,1)` : `translate(${TURN},${row * ROW + 4})`}>
              <Line d={`M${row ? 0 : -8} 17H${end}${last ? '' : `c17 0 17 ${ROW} 0 ${ROW}`}`} stroke={T.gold[0]} strokeWidth={1.7} strokeDasharray="4.4 3.1" />
              {row === 0 && <Line d="M-8 14.5l-4 5M-12 14.5l4 5" stroke={T.gold[0]} strokeWidth={1.7} />}
              {end > 0 && <rect width={end} height={ROW} fill={`url(#${id})`} />}
              {last && end + 36 <= (row % 2 ? long : w - TURN) && (
                <g transform={`translate(${end + 3},17)`}>
                  <Needle thread={T.gold[0]} turn={-6} scale={0.5} />
                </g>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/** Diamonds and small crosses, eight squares long. */
const HEM = ['...#...o', '..#.#...', '.#.r.#..', '..#.#...', '...#...o']
const STAR = ['..#..', '.#.#.', '#.o.#', '.#.#.', '..#..']
const ON_HEM = { '#': T.cream, o: T.gold, r: T.rose }
const HEM_CELL = 2.6
const HEM_UNIT = HEM_CELL * 8
/** Same as the padding in activity.css. */
const HEM_WIDTH = 20

/** Whole motifs along one side: the tile is stretched a little to fit. */
function HemSide({ id, length, turn }: { id: string; length: number; turn: string }) {
  const tiles = Math.max(1, Math.round(length / HEM_UNIT))
  return (
    <g transform={turn}>
      <rect width={tiles * HEM_UNIT} height={HEM_WIDTH} transform={`scale(${(length / tiles / HEM_UNIT).toFixed(4)},1)`} fill={`url(#${id})`} />
    </g>
  )
}

/** Navy hem around the live camera. It has its own space, so only the four corner patches touch the picture. */
export function CheckFrame({ children }: { children: ReactNode }) {
  const id = useSvgId()
  const [ref, { width: w, height: h }] = useSize<HTMLDivElement>(350, 467)
  const b = HEM_WIDTH
  const corner = b + 7
  const [across, down] = [Math.max(1, w - corner * 2), Math.max(1, h - corner * 2)]
  const patch = patchShape(1, 1, corner - 2, corner - 2, 4, 0.4, 5)
  return (
    <div ref={ref} className="art-check">
      <div className="art-check-view">{children}</div>
      <svg className="art-check-hem" aria-hidden="true" viewBox={`0 0 ${w} ${h}`}>
        <defs>
          <pattern id={id} width={HEM_UNIT} height={b} patternUnits="userSpaceOnUse">
            {Object.entries(chart(HEM, HEM_CELL, 0, (b - HEM_CELL * 5) / 2)).map(([letter, c]) => (
              <CrossStitch key={letter} crosses={c} colour={ON_HEM[letter as keyof typeof ON_HEM]} cell={HEM_CELL} />
            ))}
          </pattern>
          <g id={`${id}c`}>
            <path d={line(patch)} fill={C.felt} />
            <path d={line(patch)} fill="none" stroke={T.gold[2]} strokeWidth={1.4} strokeDasharray="5 1.6" strokeLinecap="round" />
            {Object.entries(chart(STAR, 3, corner / 2 - 7.5, corner / 2 - 7.5)).map(([letter, c]) => (
              <CrossStitch key={letter} crosses={c} colour={ON_HEM[letter as keyof typeof ON_HEM]} cell={3} />
            ))}
          </g>
        </defs>
        <path d={`M0 0H${w}V${h}H0ZM${b} ${b}V${h - b}H${w - b}V${b}Z`} fill={C.sea} />
        <path d={`M2 2H${w - 2}V${h - 2}H2Z`} fill="none" stroke={T.gold[1]} strokeWidth={1.5} strokeDasharray="5 3" strokeLinecap="round" />
        <path d={`M${b} ${b}H${w - b}V${h - b}H${b}Z`} fill="none" stroke={T.gold[1]} strokeWidth={2.6} strokeDasharray="2.1 .7" />
        <HemSide id={id} length={across} turn={`translate(${corner},0)`} />
        <HemSide id={id} length={across} turn={`translate(${corner},${h - b})`} />
        <HemSide id={id} length={down} turn={`translate(${b},${corner}) rotate(90)`} />
        <HemSide id={id} length={down} turn={`translate(${w},${corner}) rotate(90)`} />
        {[[0, 0], [w - corner, 0], [0, h - corner], [w - corner, h - corner]].map(([x, y], i) => <use key={i} href={`#${id}c`} x={x} y={y} />)}
      </svg>
    </div>
  )
}

export type ExerciseFigureProps = Omit<FigureProps, 'pose' | 'narrow'>

export function SquatFigure(props: ExerciseFigureProps) {
  return <Figure pose="squat" {...props} />
}

export function PushUpFigure(props: ExerciseFigureProps) {
  return <Figure pose="push" {...props} />
}

const phone = cached(() => {
  const body = patchShape(20, 5, 44, 78, 7, 0.5, 5)
  return {
    body: line(body),
    ticks: blanketTicks(body, 3.4, 6),
    screen: line(patchShape(26, 14, 32, 56, 3, 0.4, 9)),
    prints: [footprint(0, -5, 1), footprint(12, 6, -1)].flat().map((part) => part.shape).join(''),
  }
})

/** A phone with two footprints that are drawn on the cloth but not sewn. */
export function NoSensor() {
  const p = phone()
  return (
    <svg className="art-no-sensor" width={96} height={88} viewBox="0 0 96 88" aria-hidden="true">
      <path d={p.body} transform="translate(.8,1.8)" fill="#3C2814" opacity={0.2} />
      <path d={p.body} fill={PALE[1]} />
      <path d={p.body} fill="none" stroke={T.blue[1]} strokeWidth={1.5} strokeDasharray="5.8 1.7" strokeLinecap="round" />
      <Line d={p.ticks} stroke={T.blue[1]} strokeWidth={1.3} />
      <path d={p.screen} fill={C.plasterHi} stroke={T.blue[1]} strokeWidth={1.1} strokeDasharray="3 2" />
      <Line d="M38 76.5h8" stroke={T.blue[1]} strokeWidth={1.8} />
      <path d={p.prints} transform="translate(43,49) rotate(-90) scale(1.3)" fill="none" stroke="#5C6B8A" strokeWidth={1.1} strokeDasharray="2 1.7" strokeLinecap="round" />
      <Line d={`M64 62${LOOSE}`} stroke={T.red[1]} strokeWidth={1.5} />
    </svg>
  )
}
