import { memo, type ReactElement } from 'react'
import './badge.css'
import { FigureArt } from './FigureArt'
import { Bird, CameraArt, Carnation } from './motifs'
import { Band, CrossStitch, Line, Needle, Satin } from './Paint'
import { C, T, type Thread } from './palette'
import { cached, clamp, curve, ellipse, line, mix, patchShape, place, uneven, type Point } from './paths'
import { poseShape, type Hair, type PoseShape } from './poses'
import { blanketTicks, chart, dotted, lay } from './stitch'

export type BadgeId = 'first_check' | 'squats_100' | 'push_ups_100' | 'plank_60' | 'steps_5000' | 'steps_100000' | 'active_10' | 'points_500'

const INK = '#3F557F'
const LINEN = '#F3EBD8'
const SKY = '#B7C8D6'
const GOLD = '#F0CB7C'
const SAGE = '#C3CFA4'

/** How to draw: sewn or only planned, the size of one unit on the screen, and how much thicker lines are on a small badge. */
interface Pen {
  sewn: boolean
  scale: number
  k: number
}

const laid = cached(lay)

/** A straight-sided shape in small steps, with a hand-cut edge. Corners go clockwise. */
const cut = (corners: readonly Point[], seed: number, amount = 0.6) =>
  uneven(corners.flatMap((a, i) => {
    const b = corners[(i + 1) % corners.length]
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7))
    return Array.from({ length: n }, (_, s) => mix(a, b, s / n))
  }), amount, seed)

/** The cloth of the badge, with a little of its weave. */
function Cloth({ pen, edge, fill }: { pen: Pen; edge: readonly Point[]; fill: string }) {
  const d = line(edge)
  if (!pen.sewn) return <path d={d} fill={LINEN} stroke={INK} strokeWidth={1.4 * pen.k} strokeDasharray={`${5 * pen.k} ${3 * pen.k}`} strokeLinecap="round" />
  const weave = laid(edge, 0, 4.6, 26, 5)
  return (
    <>
      <path d={d} transform="translate(.8,1.8)" fill="#3C2814" opacity={0.28} />
      <path d={d} fill={fill} />
      <path d={weave.light} stroke="#FFF" strokeWidth={1.1} opacity={0.14} />
      <path d={weave.dark} stroke="#3C2814" strokeWidth={1.1} opacity={0.1} />
    </>
  )
}

/** A sewn shape, or its outline. */
function Piece({ pen, points, colour, degrees = 0, edge = C.ink }: { pen: Pen; points: readonly Point[]; colour: Thread; degrees?: number; edge?: string | null }) {
  if (!pen.sewn) return <path d={line(points)} fill={LINEN} stroke={INK} strokeWidth={1.2 * pen.k} strokeDasharray={`${3 * pen.k} ${2 * pen.k}`} strokeLinejoin="round" />
  const gap = pen.k > 1.2 ? 2.3 : 1.6
  return <Satin laid={laid(points, degrees, gap)} colour={colour} thread={gap * 0.72} edge={edge} edgeWidth={pen.k} />
}

/** Long stitches along a line. */
function Stitches({ pen, d, colour, width = 1.7, dash = '5 3' }: { pen: Pen; d: string; colour: string; width?: number; dash?: string }) {
  return <Line d={d} stroke={pen.sewn ? colour : INK} strokeWidth={pen.sewn ? width * pen.k : pen.k} strokeDasharray={pen.sewn ? dash : '2.6 2.8'} />
}

function Ribbon({ pen, d, colour, width }: { pen: Pen; d: string; colour: Thread; width: number }) {
  return pen.sewn ? <Band d={d} colour={colour} width={width} /> : <Stitches pen={pen} d={d} colour={INK} />
}

function Crosses({ pen, rows, cell, x, y, colours }: { pen: Pen; rows: readonly string[]; cell: number; x: number; y: number; colours: Record<string, Thread> }) {
  if (!pen.sewn) return <Line d={dotted(rows, cell, x, y)} stroke={INK} strokeWidth={cell * 0.42} />
  return Object.entries(chart(rows, cell, x, y)).map(([letter, c]) => <CrossStitch key={letter} crosses={c} colour={colours[letter]} cell={cell} />)
}

/** One of the natural bodies, with its feet on y. */
function Person({ pen, shape, hair, x, y, size }: { pen: Pen; shape: PoseShape; hair?: Hair; x: number; y: number; size: number }) {
  const { box } = poseShape(shape)
  return (
    <g transform={`translate(${(x - ((box.left + box.right) / 2) * size).toFixed(1)},${(y - box.bottom * size).toFixed(1)}) scale(${size})`}>
      <FigureArt shape={shape} hair={hair} look={pen.sewn ? 'sewn' : 'plan'} scale={size * pen.scale} />
    </g>
  )
}

// A scrap cut with zigzag scissors.
const SCRAP = Array.from({ length: 68 }, (_, i): Point => {
  const side = Math.floor(i / 17)
  const along = 10 + ((i % 17) * 100) / 17
  const out = i % 2 ? 9.5 : 4.5
  return ([[along, out], [120 - out, along], [120 - along, 120 - out], [out, 120 - along]] as const)[side]
})
const SCRAP_SEAM = line(patchShape(15, 15, 90, 90, 5, 0.5, 4))

function FirstCheck({ pen }: { pen: Pen }) {
  return (
    <>
      <Cloth pen={pen} edge={SCRAP} fill={C.felt} />
      <Stitches pen={pen} d={SCRAP_SEAM} colour={T.gold[2]} />
      <g className={pen.sewn ? undefined : 'art-badge-plan'} transform="translate(21,21) scale(1.32)"><CameraArt /></g>
      {pen.sewn ? (
        <>
          <Line d="M27 97q5 -5 10 0t10 0t10 0" stroke={T.cream[2]} strokeWidth={2.2 * pen.k} strokeDasharray="6 3" />
          <g transform="translate(58,98)"><Needle thread={T.cream[2]} turn={-14} scale={0.8} /></g>
        </>
      ) : (
        <Stitches pen={pen} d="M27 97q5 -5 10 0t10 0t10 0H86" colour={INK} />
      )}
    </>
  )
}

// A niche with a round top.
const NICHE = cut([...ellipse(60, 52, 47, 46, 40).slice(20), [107, 52], [107, 115], [13, 115]], 6)

function Squats({ pen }: { pen: Pen }) {
  return (
    <>
      <Cloth pen={pen} edge={NICHE} fill={SKY} />
      <Stitches pen={pen} d={line(NICHE)} colour={T.red[1]} dash="5.8 1.7" />
      {pen.sewn && <Stitches pen={pen} d={blanketTicks(NICHE, 6)} colour={T.red[1]} dash="none" />}
      <Ribbon pen={pen} d="M22 100H98" colour={T.green} width={6} />
      <Person pen={pen} shape="exercise:bodyweight-squat" x={60} y={99} size={1.12} />
    </>
  )
}

// A small woven rug with fringe at both ends.
const RUG = cut([[11, 25], [109, 25], [109, 95], [11, 95]], 8)
const FRINGE = Array.from({ length: 12 }, (_, i) => `M11 ${28 + i * 5.8}l-8 ${i % 3 - 0.6}M109 ${28 + i * 5.8}l8 ${1.2 - (i % 3)}`).join('')
const TEETH = ['#...'.repeat(6) + '#', '.#.#'.repeat(6) + '.', '..#.'.repeat(6) + '.']

function PushUps({ pen }: { pen: Pen }) {
  return (
    <>
      <Line d={FRINGE} stroke={pen.sewn ? T.red[1] : INK} strokeWidth={(pen.sewn ? 1.8 : 0.9) * pen.k} />
      <Cloth pen={pen} edge={RUG} fill={GOLD} />
      <Ribbon pen={pen} d="M12 29H108M12 91H108" colour={T.red} width={5} />
      <Crosses pen={pen} rows={TEETH} cell={3.6} x={15} y={33} colours={{ '#': T.blue }} />
      <Person pen={pen} shape="push" x={60} y={86} size={0.95} />
    </>
  )
}

// The lower edge is cut like waves.
const SEA_CLOTH = uneven([
  ...curve([[7, 88], [6, 40], [22, 10], [60, 4], [98, 10], [114, 40], [113, 88]], false, 6),
  ...[0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3, 4, 5].map((s): Point => [113 - i * 26.5 - s * 4.42, 103 + 11 * Math.sin((Math.PI * s) / 6)])),
  [7, 103],
], 0.4, 9)
const HULL = curve([[9, 62], [17, 77], [34, 82], [60, 83], [88, 82], [103, 75], [111, 58], [106, 82], [94, 97], [60, 100], [28, 97], [14, 82]], true, 4)
const SAIL = curve([[53, 13], [74, 25], [88, 44], [86, 52], [53, 52]], true, 5)
const FLAG: Point[] = [[50, 11], [34, 8], [38, 13], [34, 18], [50, 20]]
const WAVES = [0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3, 4, 5].map((s): Point => [113 - i * 26.5 - s * 4.42, 103 + 10 * Math.sin((Math.PI * s) / 6)]))
const WATER: Point[] = [...curve([[7, 93], [21, 89], [34, 94], [47, 89], [60, 94], [73, 89], [86, 94], [99, 89], [113, 93]], false, 4), ...WAVES, [7, 103]]
const FOAM = 'M16 99q6 -5 12 0M42 101q6 -5 12 0M68 100q6 -5 12 0M93 99q5 -5 11 0'

function SteadyShip({ pen }: { pen: Pen }) {
  return (
    <>
      <Cloth pen={pen} edge={SEA_CLOTH} fill="#FBF5E6" />
      <Stitches pen={pen} d={line(SEA_CLOTH)} colour={T.blue[1]} width={2.4} dash="2.6 1.5" />
      <Line d="M51.5 10V82" stroke={pen.sewn ? T.brown[1] : INK} strokeWidth={(pen.sewn ? 2.6 : 1) * pen.k} strokeDasharray={pen.sewn ? '6 .6' : '3 3'} />
      <Piece pen={pen} points={FLAG} colour={T.gold} />
      <Piece pen={pen} points={SAIL} colour={T.red} degrees={78} />
      <Stitches pen={pen} d="M56 30H76M56 41H84" colour={T.cream[2]} dash="5 2.4" />
      <Piece pen={pen} points={HULL} colour={T.brown} />
      <Ribbon pen={pen} d="M20 84Q60 93 101 82" colour={T.gold} width={5} />
      <Person pen={pen} shape="exercise:plank" x={61} y={83.5} size={0.8} />
      <Piece pen={pen} points={WATER} colour={T.blue} edge={null} />
      {pen.sewn && <Stitches pen={pen} d={FOAM} colour={T.cream[1]} dash="none" />}
    </>
  )
}

// A tall flag with two points, hanging from a stick.
const FLAG_CLOTH = cut([[25, 11], [95, 11], [95, 116], [60, 101], [25, 116]], 12)
const LOOPS = 'M34 4V14M51.5 4V14M69 4V14M86 4V14'

function GoodWalk({ pen }: { pen: Pen }) {
  return (
    <>
      <Cloth pen={pen} edge={FLAG_CLOTH} fill={SAGE} />
      <Stitches pen={pen} d="M30 17V107L60 94.5L90 107V17" colour={T.green[0]} />
      <Piece pen={pen} points={curve([[16, 5], [60, 4], [104, 5], [105, 9], [60, 9.6], [15, 9]], true, 3)} colour={T.brown} />
      <Ribbon pen={pen} d={LOOPS} colour={T.green} width={6} />
      <Person pen={pen} shape="walk" x={60} y={95} size={0.79} />
    </>
  )
}

// A square on its point, with a road to a white island house.
const DIAMOND = cut([[60, 2], [118, 60], [60, 118], [2, 60]], 15)
const DIAMOND_SEAM = 'M60 7.5L112.5 60L60 112.5L7.5 60Z'
const FAR_HILLS = curve([[21, 57], [34, 46], [48, 50], [66, 48], [86, 46], [99, 57], [104, 64], [60, 70], [16, 64]], true, 4)
const NEAR_HILLS: Point[] = [...curve([[14, 62], [32, 58], [56, 65], [80, 60], [106, 62]], false, 5), [60, 107]]
const ROAD = curve([[62, 50], [70, 58], [58, 66], [43, 75], [56, 84], [66, 93], [55, 102], [60, 107], [66, 101], [82, 91], [72, 80], [60, 74], [72, 67], [77, 58], [66, 49]], true, 4)
const HOUSE: Point[] = [[44, 34], [76, 34], [76, 50], [44, 50]]
const DOME = curve([[50, 34], [52, 26], [60, 21], [68, 26], [70, 34]], true, 3)
const DOOR = curve([[57, 50], [57, 43], [60, 40], [63, 43], [63, 50]], true, 3)

function LongRoad({ pen }: { pen: Pen }) {
  return (
    <>
      <Cloth pen={pen} edge={DIAMOND} fill="#F7E3B4" />
      <Piece pen={pen} points={FAR_HILLS} colour={T.blue} degrees={20} edge={null} />
      <Piece pen={pen} points={HOUSE} colour={T.cream} degrees={90} />
      <Piece pen={pen} points={DOME} colour={T.red} />
      <Piece pen={pen} points={DOOR} colour={T.night} edge={null} />
      <Piece pen={pen} points={NEAR_HILLS} colour={T.green} degrees={-24} edge={null} />
      <Piece pen={pen} points={ROAD} colour={T.gold} degrees={8} />
      <Ribbon pen={pen} d={DIAMOND_SEAM} colour={T.red} width={6} />
    </>
  )
}

// Ten petals, one for each day.
const PETALS = Array.from({ length: 120 }, (_, i): Point => {
  const a = (i / 120) * 2 * Math.PI - Math.PI / 2
  const r = 46 + 12 * Math.abs(Math.cos(a * 5 + Math.PI / 2 * 5)) ** 0.7
  return [60 + r * Math.cos(a), 60 + r * Math.sin(a)]
})
const DAY = ['r.r', '.o.', 'r.r']

function TenDays({ pen }: { pen: Pen }) {
  return (
    <>
      <Cloth pen={pen} edge={PETALS} fill={C.sea} />
      <Stitches pen={pen} d={line(place(PETALS, 60 * 0.06, 60 * 0.06, 0.94))} colour={T.gold[1]} dash="4 2.4" />
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * 2 * Math.PI - Math.PI / 2
        return <Crosses key={i} pen={pen} rows={DAY} cell={4} x={60 + 42 * Math.cos(a) - 6} y={60 + 42 * Math.sin(a) - 6} colours={{ r: T.cream, o: T.gold }} />
      })}
      <g className={pen.sewn ? undefined : 'art-badge-plan'} transform="translate(60,51) scale(1.45)"><Carnation /></g>
      {!pen.sewn && <Stitches pen={pen} d="M60 74V94" colour={INK} />}
    </>
  )
}

// The finished cloth: a full border, a bird and a tassel on every corner.
const FULL = cut([[12, 12], [108, 12], [108, 108], [12, 108]], 21)
const ROW = '#.o.'.repeat(4) + '#'
const CORNER: Point[] = [[13, 13], [25, 13], [25, 25], [13, 25]]
const TASSELS = [[12, 12, -1, -1], [108, 12, 1, -1], [108, 108, 1, 1], [12, 108, -1, 1]].map(([x, y, a, b]) => `M${x} ${y}l${a * 9} ${b * 4}M${x} ${y}l${a * 8} ${b * 8}M${x} ${y}l${a * 4} ${b * 9}`).join('')
const GARDEN = ['r...r...r...r', '.g.g.g.g.g.g.', '..g...g...g..']

function FullCloth({ pen }: { pen: Pen }) {
  const colours = { '#': T.cream, o: T.gold }
  return (
    <>
      <Line d={TASSELS} stroke={pen.sewn ? T.red[1] : INK} strokeWidth={(pen.sewn ? 2.2 : 0.9) * pen.k} />
      <Cloth pen={pen} edge={FULL} fill="#FBF5E6" />
      <Ribbon pen={pen} d="M12 18.5H108M12 101.5H108M18.5 25V95M101.5 25V95" colour={T.blue} width={13} />
      {[0, 90, 180, 270].map((turn) => (
        <g key={turn} transform={`rotate(${turn} 60 60)`}>
          <Crosses pen={pen} rows={[ROW]} cell={4} x={26} y={16.5} colours={colours} />
          <Piece pen={pen} points={CORNER} colour={T.red} edge={T.gold[1]} />
        </g>
      ))}
      <g className={pen.sewn ? undefined : 'art-badge-plan'} transform="translate(64,55) scale(.9)"><Bird gap={pen.k > 1.2 ? 2.4 : 1.6} /></g>
      <Crosses pen={pen} rows={GARDEN} cell={4} x={34} y={78} colours={{ r: T.red, g: T.green }} />
    </>
  )
}

/** For a badge that this version of the app does not know. */
function Plain({ pen }: { pen: Pen }) {
  const edge = patchShape(14, 14, 92, 92, 14, 0.8, 31)
  return (
    <>
      <Cloth pen={pen} edge={edge} fill={GOLD} />
      <Stitches pen={pen} d={line(edge)} colour={T.blue[1]} dash="5.8 1.7" />
      <Stitches pen={pen} d={blanketTicks(edge, 6)} colour={T.blue[1]} dash="none" />
    </>
  )
}

const PICTURES: Record<BadgeId, (props: { pen: Pen }) => ReactElement> = {
  first_check: FirstCheck,
  squats_100: Squats,
  push_ups_100: PushUps,
  plank_60: SteadyShip,
  steps_5000: GoodWalk,
  steps_100000: LongRoad,
  active_10: TenDays,
  points_500: FullCloth,
}
const known = (id: string): id is BadgeId => Object.hasOwn(PICTURES, id)

const penFor = (size: number, sewn: boolean): Pen => ({ sewn, scale: size / 120, k: clamp(100 / size, 1, 1.4) })

export interface BadgeDrawingProps {
  /** An id from the server. One that is not known gets a plain patch. */
  id: BadgeId | (string & {})
  earned: boolean
  size?: number
  className?: string
}

/** A small cloth patch for one badge: sewn when it is earned, and only its plan before that. The name must stand next to it as text. */
export const BadgeDrawing = memo(function BadgeDrawing({ id, earned, size = 72, className = '' }: BadgeDrawingProps) {
  const Picture = known(id) ? PICTURES[id] : Plain
  return (
    <svg className={`art-badge ${className}`} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <Picture pen={penFor(size, earned)} />
    </svg>
  )
})

const RIBBON = (() => {
  const wave = (x: number, y: number) => y + 5 * Math.sin((x - 8) / 16.5)
  const xs = Array.from({ length: 27 }, (_, i) => 8 + i * 4)
  return {
    cloth: [...xs.map((x): Point => [x, wave(x, 14)]), [101, wave(101, 28)] as Point, ...[...xs].reverse().map((x): Point => [x, wave(x, 42)]), [19, wave(19, 28)] as Point],
    seams: [18, 38].map((y) => line(xs.slice(3, -3).map((x): Point => [x, wave(x, y)]), false)).join(''),
    wave,
  }
})()
const RIBBONS: Record<number, { cloth: string; seam: string; flower: Thread }> = {
  50: { cloth: GOLD, seam: T.red[1], flower: T.red },
  100: { cloth: T.blue[1], seam: T.gold[2], flower: T.cream },
  200: { cloth: C.felt, seam: T.gold[2], flower: T.cream },
}

export interface RewardClothProps {
  pesos: number
  /** Width. */
  size?: number
  className?: string
}

/** A cloth ribbon with one flower for every 50 pesos. The amount must stand next to it as text. */
export const RewardCloth = memo(function RewardCloth({ pesos, size = 96, className = '' }: RewardClothProps) {
  const { cloth, seam, flower } = RIBBONS[pesos] ?? RIBBONS[50]
  const flowers = pesos in RIBBONS ? pesos / 50 : 1
  const pen = penFor(size, true)
  return (
    <svg className={`art-badge ${className}`} width={size} height={size * 0.475} viewBox="0 0 120 57" aria-hidden="true">
      <Cloth pen={pen} edge={RIBBON.cloth} fill={cloth} />
      <Stitches pen={pen} d={RIBBON.seams} colour={seam} />
      {Array.from({ length: flowers }, (_, i) => {
        const x = 60 + (i - (flowers - 1) / 2) * 19
        return <Crosses key={i} pen={pen} rows={DAY} cell={4.4} x={x - 6.6} y={RIBBON.wave(x, 28) - 6.6} colours={{ r: flower, o: T.gold }} />
      })}
    </svg>
  )
})
