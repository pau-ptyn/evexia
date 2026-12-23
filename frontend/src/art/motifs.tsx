import { Fill, Line, Satin } from './Paint'
import { C, T } from './palette'
import { cached, curve, ellipse, line, place, type Point } from './paths'
import { lay } from './stitch'

const birdParts = cached((gap: number) => {
  const tail = [0, 1, 2].map((i) => lay(curve([[-10, -1 + i * 2], [-24, -9 + i * 6], [-40, -14 + i * 9], [-42, -8 + i * 9], [-26, -2 + i * 5], [-9, 5]], true, 4), 102 - i * 14, gap))
  return {
    tail,
    body: lay(curve([[-13, 1], [-4, -8], [7, -9], [11, -17], [18, -20], [24, -15], [23, -8], [19, 0], [10, 9], [-3, 10]], true, 4), 60, gap),
    wing: lay(curve([[-9, 0], [-1, -5], [9, -3], [5, 4], [-4, 6]], true, 4), -20, gap),
    beak: lay([[23, -15], [31, -12], [23, -10.5]], 0, gap),
  }
})
const TAIL = [T.red, T.gold, T.blue]

/** Island bird with a long tail, looking right. About 74 x 46, centred near 0,0. */
export function Bird({ gap = 1.6 }: { gap?: number }) {
  const b = birdParts(gap)
  return (
    <>
      <Line d="M4 10L5 17H9M-1 10L0 17H4" stroke={T.gold[0]} strokeWidth={1.3} />
      <Line d="M12 -20L10 -26M16 -21L17 -28" stroke={T.red[1]} strokeWidth={1.5} />
      {b.tail.map((t, i) => <Satin key={i} laid={t} colour={TAIL[i]} edgeWidth={0.9} />)}
      <Satin laid={b.body} colour={T.blue} />
      <Satin laid={b.wing} colour={T.red} edge={null} />
      <Line d="M-5 1.5L5 -.5" stroke={T.cream[1]} strokeWidth={1.2} strokeDasharray="2 2.2" />
      <Satin laid={b.beak} colour={T.gold} edge={null} />
      <circle cx={18} cy={-14} r={2.2} fill={T.cream[2]} />
      <circle cx={18.3} cy={-14} r={1.1} fill={C.ink} />
    </>
  )
}

const petal: Point[] = [[0, 4], [-3.6, -5], [-3, -12], [0, -9.5], [3, -12], [3.6, -5]]
const flowerParts = cached(() => ({
  leaves: [-1, 1].map((k) => lay(curve([[0, 22], [k * 9, 15], [k * 13, 6], [k * 4, 13]], true, 3), k * 40, 1.5)),
  petals: [-46, 46, -23, 23, 0].map((turn) => lay(place(curve(petal.map(([x, y]): Point => [x, y - 4]), true, 3), 0, 4, 1, turn), turn + 90, 1.5)),
  cup: lay(curve([[-5, 5], [0, 1], [5, 5], [3, 11], [-3, 11]], true, 3), 0, 1.5),
}))

/** Carnation on a stem, from y = -14 down to y = 30. */
export function Carnation() {
  const f = flowerParts()
  return (
    <>
      <Line d="M0 30Q2.5 18 0 4" stroke={T.green[1]} strokeWidth={1.8} strokeDasharray="4 .4" />
      {f.leaves.map((l, i) => <Satin key={i} laid={l} colour={T.green} edge={null} />)}
      {f.petals.map((l, i) => <Satin key={i} laid={l} colour={i === 2 || i === 3 ? T.rose : T.red} edge={null} />)}
      <Satin laid={f.cup} colour={T.green} edge={null} />
    </>
  )
}

const camera = cached(() => ({
  body: lay(curve([[3, 13], [15, 11], [19, 4], [36, 4], [40, 11], [52, 13], [53, 45], [28, 46.5], [3, 45]], true, 2), 90, 1.7),
  lens: lay(ellipse(28, 28, 13.5), 30, 1.6),
  glass: lay(ellipse(28, 28, 6), -20, 1.5),
  light: lay([[44, 17], [49.5, 17], [49.5, 21.5], [44, 21.5]], 0, 1.4),
}))

/** Camera in a 56 x 50 box. */
export function CameraArt() {
  const c = camera()
  return (
    <>
      <Satin laid={c.body} colour={T.cream} thread={1.2} edge={T.gold[1]} edgeWidth={2} />
      <Satin laid={c.lens} colour={T.night} edge={null} />
      <circle cx={28} cy={28} r={11.6} fill="none" stroke={T.gold[1]} strokeWidth={4.6} strokeDasharray="1.7 .75" />
      <Satin laid={c.glass} colour={T.blue} edge={null} />
      <Fill d={line([[25, 25], [27.5, 24], [26, 26.5]])} fill={C.cream} />
      <Satin laid={c.light} colour={T.red} edge={null} />
    </>
  )
}
