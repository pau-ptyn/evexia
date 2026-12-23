/** The long jumper of the logo, for the loading screen. It keeps the round body of the logo. */
import { angle, bone, curve, ellipse, joint, mix, place, type Point } from '../paths'
import type { Cloth } from './rig'

/** A foot is ankle, toe and knee side; a hand is position and elbow side. */
type Foot = readonly [Point, Point, number?]
type Hand = readonly [Point, number?]
interface Joints {
  hip: Point
  shoulder: Point
  head: Point
  turn?: number
  nearFoot: Foot
  farFoot: Foot
  nearHand: Hand
  farHand: Hand
  hair: 'short' | 'bun'
  /** Stone weights of a long jumper. */
  stones?: readonly Point[]
  /** Something to lean on. */
  block?: string
  band?: string
  weights?: readonly Point[]
}

const JUMPER: Joints = { hip: [-20, 74], shoulder: [-13, 47], head: [-3, 33], turn: 10, nearFoot: [[-1, 95], [9, 98]], farFoot: [[6, 94], [16, 97]], nearHand: [[14, 43], 1], farHand: [[20, 38], 1], hair: 'short', stones: [[19, 43], [26, 37]] }

/** Outlines of the body around its bones. */
const FORM = {
  thigh: [[-0.1, 4, 5.5], [0.06, 7, 8], [0.3, 7.9, 7.2], [0.62, 6.2, 5], [0.86, 4.7, 3.9], [1.02, 4.4, 3.6], [1.12, 2.2, 2]],
  shin: [[-0.1, 2.6, 1.8], [0.02, 4.4, 3.5], [0.16, 3.9, 5.2], [0.34, 3.5, 6], [0.56, 2.9, 4.2], [0.8, 2, 2.2], [1, 2, 2.1], [1.06, 1.5, 1.6]],
  upper: [[-0.14, 3, 3], [0.04, 5.4, 5.4], [0.3, 5.6, 5.4], [0.62, 4.8, 4.2], [0.9, 3.7, 3.7], [1.06, 2.4, 2.8]],
  fore: [[-0.1, 1.8, 2.2], [0.05, 3, 3.3], [0.26, 3.9, 3.3], [0.6, 2.8, 2.4], [0.95, 1.9, 1.9], [1.05, 1.5, 1.5]],
  torso: [[-0.1, 2.4, 3], [0.02, 6, 7.5], [0.14, 9.5, 9.6], [0.32, 10.6, 9.4], [0.55, 8, 7.4], [0.74, 7, 6.8], [0.9, 7.4, 8], [1.03, 6.4, 7.6], [1.12, 3, 4]],
  neck: [[-0.1, 4, 4], [0.5, 3.7, 3.7], [1.1, 3.3, 3.3]],
} as const
const FOOT: Point[] = [[-2.4, -2.6], [-4, 0.4], [-4.2, 2.6], [-2.6, 4], [3, 3.2], [8, 4.2], [12.6, 4.3], [14, 3], [12, 1.6], [7, -0.6], [2.6, -3]]
const HAND: Point[] = [[-1.6, -1.7], [2, -2.4], [4, -3.6], [5.2, -3], [4.4, -1.6], [8.4, -1], [9.4, 0.2], [8, 1.6], [3.4, 2.3], [-1.4, 1.7]]
const FIST: Point[] = [[-1.6, -1.8], [1.4, -3], [4.4, -2.8], [5.6, -0.6], [5, 2], [2, 3], [-1.4, 1.8]]
const FACE: Point[] = [[-1, 7], [-5, 5], [-7.6, 1], [-8, -3.4], [-5.6, -7.4], [-1, -9], [3, -8.2], [5.4, -5.8], [6.3, -3], [7.4, -0.6], [9.1, 1.6], [8.7, 2.4], [7, 2.6], [7.6, 3.6], [6.8, 4.2], [7.4, 5], [6.6, 5.8], [6.6, 7.4], [5, 8.6], [2.4, 8.2]]
const HAIR: Point[] = [[5.4, -5.8], [3, -8.4], [-1, -9.4], [-5.8, -7.8], [-8.6, -3.4], [-8.4, 1.4], [-8, 5], [-5, 6.4], [-3.4, 3.6], [-2.4, 0.4], [0.4, -0.8], [1, -3.6], [3.4, -4.4]]
const BUN: Point[] = [[-7, -5.6], [-9.6, -9.6], [-14, -8.8], [-15, -4.8], [-12, -2], [-8, -2.4]]
const HEADBAND: Point[] = [[-9, 0.4], [-8.4, -2.2], [-3.2, -9], [5.6, -8.6], [6, -5.6], [-2.4, -6], [-6.6, -0.4]]
const WEIGHT: Point[] = [[-7.5, -4.6], [-3.6, -4.6], [-3.6, -1.7], [3.6, -1.7], [3.6, -4.6], [7.5, -4.6], [7.5, 4.6], [3.6, 4.6], [3.6, 1.7], [-3.6, 1.7], [-3.6, 4.6], [-7.5, 4.6]]
const STONE: Point[] = [[-7, 1], [-7.5, -4], [-3, -6.4], [1.5, -4.4], [6, -6], [9.5, -3], [9, 2], [4, 4.6], [0, 3], [-4, 4.4]]


const LEG = [22, 21] as const
const ARM = [14.5, 14] as const

export function drawJumper() {
  const p = JUMPER
  const { hip, shoulder, head, turn = 0 } = p
  const length = Math.hypot(hip[0] - shoulder[0], hip[1] - shoulder[1])
  const top = mix(shoulder, hip, -5 / length)
  const spine = angle(top, hip)
  /** Point at a share of the spine, k to the front. */
  const on = (t: number, k: number): Point => {
    const q = mix(top, hip, t)
    const l = length + 5
    return [q[0] + ((hip[1] - top[1]) / l) * k, q[1] - ((hip[0] - top[0]) / l) * k]
  }
  const onHead = (points: readonly Point[]) => place(points, head[0], head[1], 1, turn)
  const parts: [Cloth, Point[], number][] = []

  const leg = ([ankle, toe, side = -1]: Foot, from: Point) => {
    const knee = joint(from, ankle, LEG[0], LEG[1], side)
    parts.push(
      ['shoe', place(curve(FOOT, true, 3), ankle[0], ankle[1], 0.82, angle(ankle, toe) - 17), 90],
      ['sock', bone(knee, ankle, FORM.shin, 0.95), angle(knee, ankle) + 90],
      ['hose', bone(from, knee, FORM.thigh, 1.04), angle(from, knee) + 90],
    )
  }
  const holding = Boolean(p.band || p.weights || p.stones)
  const arm = ([wrist, side = 1]: Hand, from: Point) => {
    const elbow = joint(from, wrist, ARM[0], ARM[1], side)
    const along = angle(elbow, wrist)
    const flat = wrist[1] > 88
    parts.push(
      ['skin', place(curve(holding ? FIST : HAND, true, 3), wrist[0], wrist[1], 0.95, flat ? (Math.cos((along * Math.PI) / 180) < -0.3 ? 172 : 8) : along), along],
      ['skin', bone(elbow, wrist, FORM.fore, 0.98), along + 90],
      ['sleeve', bone(from, elbow, FORM.upper, 1.02), angle(from, elbow) + 90],
    )
  }

  leg(p.farFoot, [hip[0] + 2, hip[1]])
  arm(p.farHand, [shoulder[0] + 2, shoulder[1]])
  if (p.stones) parts.push(['stone', place(curve(STONE, true, 3), p.stones[1][0], p.stones[1][1]), 10])
  const neckEnd = onHead([[-2, 4.6]])[0]
  parts.push(['skin', bone(mix(top, hip, 0.1), neckEnd, FORM.neck), spine + 90], ['vest', bone(top, hip, FORM.torso), spine + 90])
  leg(p.nearFoot, hip)
  parts.push(['sash', curve([on(0.74, 9.4), on(0.74, 0), on(0.74, -9.4), on(0.96, -10), on(0.98, 0), on(0.96, 10)], true, 3), spine])
  if (p.block) parts.unshift(['block', curve([[20, 57.5], [28, 56.8], [36, 57.5], [36.5, 78], [36.3, 99], [28, 98.4], [20.3, 99], [19.8, 78]], true, 3), 0])
  const bun = parts.length
  parts.push(['hair', onHead(curve(BUN, true, 3)), 40], ['skin', onHead(curve(FACE, true, 2)), 0], ['hair', onHead(curve(HAIR, true, 2)), 60], ['headband', onHead(HEADBAND), 80])
  if (p.stones) parts.push(['stone', place(curve(STONE, true, 3), p.stones[0][0], p.stones[0][1]), 10])
  arm(p.nearHand, shoulder)
  for (const w of p.weights ?? []) parts.push(['iron', place(WEIGHT, w[0], w[1]), 90])

  const all = parts.filter((_, i) => i !== bun || p.hair === 'bun').flatMap(([, points]) => points)
  const xs = all.map((q) => q[0])
  const ys = all.map((q) => q[1])
  return {
    parts, bun, head, hair: p.hair, band: p.band,
    chest: on(0.38, 0.5),
    eyes: [onHead(ellipse(4.3, -1.3, 1.1, 1.1, 8))],
    /** Where loose threads hang on a day that was missed. */
    loose: [on(0.4, 0), mix(p.nearFoot[0], hip, 0.45)] as const,
    box: { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) },
  }
}
