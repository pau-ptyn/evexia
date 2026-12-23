import { memo } from 'react'
import { Fill, Line, Satin } from './Paint'
import { C, T, type Thread } from './palette'
import { cached, curve, ellipse, place, round, uneven, type Point } from './paths'
import type { FoodKind } from './foodPaths'
import { lay, type Laid } from './stitch'

/** One sewn shape: outline, thread, direction and colour of the edge. */
type Piece = readonly [points: readonly Point[], colour: Thread, degrees: number, edge?: string | null]
interface Food {
  pieces: readonly Piece[]
  /** Single stitches on top: path, colour, thickness. */
  stitches?: readonly (readonly [string, string, number])[]
}

const soft = (points: readonly Point[]) => curve(points, true, 4)
const FROTH: Thread = ['#D9C39A', '#EFDDB5', '#FBF1D7']
const TAN: Thread = ['#B97B35', '#D39A4F', '#E7B977']
const JUICE: Thread = ['#C9642A', '#E08A3C', '#EFA75E']
const EDGE = { cream: '#A88C5C', gold: '#A86D14', dark: '#2A1710', green: '#2C4A26', blue: '#1C426F' }

const CHUNK: Point[] = [[-16, -4], [-8, -11], [6, -11], [16, -5], [15, 6], [4, 11], [-10, 10], [-17, 4]]
const leaf = (x: number, y: number, s: number, turn: number) => place(soft([[-12, 0], [-2, -5], [12, 0], [-2, 5]]), x, y, s, turn)
const bigLeaf = (x: number, turn: number) => place(soft([[-2, 8], [-5, -3], [-12, -14], [-6, -26], [1, -28], [8, -26], [12, -14], [4, -3], [3, 8]]), x, 12, 1, turn)
const bowl = (inside: Thread, edge: string): Piece[] => [
  [soft([[-22, -4], [-18, 9], [-8, 17], [8, 17], [18, 9], [22, -4], [0, 0]]), T.cream, 90, EDGE.blue],
  [ellipse(0, -4.5, 22, 8), T.cream, 0, EDGE.blue],
  [ellipse(0, -4.5, 18.5, 5.8), inside, 0, edge],
]
const ZIGZAG = 'M-16 5L-12.5 9L-9 5.500L-5.5 10L-2 6.500L1.5 10L5 6.500L8.5 10L12 5.500L15.5 9'

const grains = Array.from({ length: 34 }, (_, i) => {
  const a = i * 2.4
  const q = Math.sqrt((i + 0.5) / 34) * 18
  const t = i * 1.7
  return `M${round(q * Math.cos(a))} ${round(q * 0.86 * Math.sin(a))}l${round(2.4 * Math.cos(t))} ${round(2.4 * Math.sin(t))}`
}).join('')

/** All foods in a box from -24 to 24. */
const FOODS: Record<FoodKind, Food> = {
  rice: { pieces: [[uneven(ellipse(0, 0, 22, 19), 1.1, 4), T.cream, 24, EDGE.cream]], stitches: [[grains, '#B79F73', 1]] },
  egg: {
    pieces: [[uneven(ellipse(0, 0, 21, 18.5), 1.9, 33), T.cream, -30, EDGE.gold], [ellipse(1, 0, 9.8), T.gold, 40, EDGE.gold]],
    stitches: [['M-4 -4.500L-1 -6.5', C.cream, 1.6]],
  },
  meat: {
    pieces: [
      [uneven(ellipse(0, 0, 23.5, 18.4), 1.1, 12), T.brown, 8, EDGE.dark],
      [place(soft(CHUNK), -9.9, -4.7, 0.56, -12), T.amber, 58, EDGE.dark],
      [place(soft(CHUNK), 9.9, -4.2, 0.56, 24), T.amber, 94, EDGE.dark],
      [place(soft(CHUNK), 0.5, 7.4, 0.56, 4), T.amber, 74, EDGE.dark],
      [leaf(10.8, 10.4, 0.55, -28), T.green, 30, null],
    ],
  },
  chicken: {
    pieces: [
      [soft([[6, 5], [14, 12], [19, 10], [22, 14], [21, 18], [16, 20], [12, 18], [3, 9]]), T.cream, 45, EDGE.gold],
      [soft([[-19, -2], [-16, -13], [-4, -17], [8, -14], [14, -4], [11, 5], [0, 10], [-12, 11]]), T.amber, 60, EDGE.dark],
    ],
    stitches: [['M-14 -5L-10 -10M-9 -3L-4 -11M-3 -1L2 -10', T.gold[2], 1.6]],
  },
  fish: {
    pieces: [
      [soft([[8, 0], [15, -8], [21, -12], [18, 0], [21, 12], [15, 8]]), T.night, 0, EDGE.blue],
      [soft([[-7, -9], [1, -15], [6, -7]]), T.night, 70, EDGE.blue],
      [soft([[-22, 1], [-15, -8], [-3, -11], [8, -5], [13, 0], [8, 6], [-4, 11], [-16, 8]]), T.blue, 90, C.ink],
      [soft([[-19, 4], [-8, 4], [6, 5], [-3, 9], [-14, 8]]), T.cream, 90, null],
    ],
    stitches: [['M-11 -7Q-7 0 -11 7', T.cream[1], 1.5], ['M-5 -5l2 3l-2 3M1 -5l2 3l-2 3M7 -4l2 3l-2 3', T.gold[2], 1.3], ['M-16 -1.500h.01', C.cream, 3.4], ['M-16 -1.500h.01', C.ink, 1.7]],
  },
  vegetables: {
    pieces: [[bigLeaf(-5, -34), T.green, -76, EDGE.green], [bigLeaf(6, 32), T.green, 76, EDGE.green], [bigLeaf(0, -2), T.green, 40, EDGE.green]],
    stitches: [['M0 17V-12M0 -3L-5 -8M0 -3L5 -8M0 -10L-4 -14M0 -10L4 -14M-5 9L-17 -7M6 9L17 -7', T.cream[2], 1.4], ['M-6 15L7 16M-6 17.500L7 18.5', T.red[1], 1.6]],
  },
  noodles: {
    pieces: [...bowl(TAN, EDGE.gold), [soft([[-17, -5], [-12, -14], [0, -17], [12, -14], [17, -5], [0, 0]]), T.gold, 15, EDGE.gold]],
    stitches: [['M-13 -5Q-9 -14 -3 -8T7 -7T13 -8M-8 -12Q-2 -16 3 -11T11 -11', C.cream, 1.5], ['M-5 -12L0 -14', T.green[1], 3], ['M6 -5L10 -4', T.red[1], 3], [ZIGZAG, T.blue[1], 1.5]],
  },
  soup: {
    pieces: [...bowl(JUICE, EDGE.gold), [leaf(6, -6, 0.5, -12), T.green, 40, null], [place(soft(CHUNK), -5, -4.5, 0.34, 0), T.brown, 60, null]],
    stitches: [['M-6 -15q-3 -3 0 -5t0 -4M4 -15q-3 -3 0 -5t0 -4', '#5C6B8A', 1.6], [ZIGZAG, T.red[1], 1.5]],
  },
  bread: {
    pieces: [[soft([[-21, 6], [-19, -7], [-8, -14], [8, -14], [19, -7], [21, 6], [12, 11], [-12, 11]]), TAN, 90, EDGE.dark]],
    stitches: [['M-12 -4L-7 -10M-3 -3L2 -10M6 -3L11 -9', C.cream, 2.2], ['M-16 5h.01M-10 7h.01M-3 5h.01M4 7h.01M11 5h.01M16 6h.01', T.brown[1], 1.7]],
  },
  fruit: {
    pieces: [
      [soft([[-17, 7], [-18, -5], [-9, -14], [6, -15], [17, -7], [18, 4], [10, 14], [-4, 16]]), T.gold, 60, EDGE.gold],
      [soft([[8, -13], [16, -7], [17, 4], [10, 13], [5, 14], [11, 4], [12, -5]]), T.rose, 80, null],
      [soft([[0, -16], [6, -23], [14, -23], [19, -19], [12, -15]]), T.green, 20, EDGE.green],
    ],
    stitches: [['M-2 -14V-20', T.brown[1], 2]],
  },
  drink: {
    pieces: [[[[-13, -15], [13, -15], [10, 18], [-10, 18]], T.cream, 0, EDGE.blue], [[[-11.5, -6], [11.5, -6], [9.2, 16], [-9.2, 16]], JUICE, 90, null]],
    stitches: [['M3 -8L8 -22L14 -23', T.red[1], 2.4], ['M-7 6L-6 13M-4 0h4v4h-4ZM3 5h4v4h-4Z', C.cream, 1.5]],
  },
  dessert: {
    pieces: [
      [ellipse(0, 12, 22.5, 7.2), T.cream, 0, EDGE.blue],
      [soft([[-12, -9], [-14, 0], [-16, 9], [0, 13], [16, 9], [14, 0], [12, -9]]), FROTH, 90, EDGE.gold],
      [soft([[-12.5, -9], [-7, -14], [7, -14], [12.5, -9], [11, -2], [7, -4], [3, 1], [-3, -3], [-8, 1], [-12, -3]]), T.brown, 0, null],
    ],
    stitches: [['M-7 -10.500L6 -11.5', T.amber[2], 1.6]],
  },
  other: {
    pieces: [[ellipse(0, 0, 21.5), T.cream, 30, EDGE.blue]],
    stitches: [['M0 -13L0 13M-13 0L13 0', T.blue[1], 1.6], ['M-9 -9L9 9M-9 9L9 -9', T.red[1], 1.6], ['M0 -17h.01M12 -12h.01M17 0h.01M12 12h.01M0 17h.01M-12 12h.01M-17 0h.01M-12 -12h.01', T.gold[0], 2.6]],
  },
}

const sewn = cached((kind: FoodKind, gap: number): Laid[] => FOODS[kind].pieces.map(([points, , degrees], i) => lay(points, degrees, gap, 9, i + 5)))

/** One food, for use inside any svg. r is half of its width. */
export const FoodArt = memo(function FoodArt({ kind, cx, cy, r }: { kind: FoodKind; cx: number; cy: number; r: number }) {
  const scale = r / 23
  const gap = scale > 1.2 ? 1.05 : 1.5
  const { pieces, stitches = [] } = FOODS[kind]
  return (
    <g transform={`translate(${cx},${cy}) scale(${scale.toFixed(2)})`}>
      {sewn(kind, gap).map((laid, i) => (
        <Satin key={i} laid={laid} colour={pieces[i][1]} thread={gap * 0.72} edge={pieces[i][3]} edgeWidth={1.2 / Math.max(1, scale)} />
      ))}
      {stitches.map(([d, colour, width], i) => (d.includes('Z') ? <Fill key={i} d={d} fill={colour} /> : <Line key={i} d={d} stroke={colour} strokeWidth={width} />))}
    </g>
  )
})
