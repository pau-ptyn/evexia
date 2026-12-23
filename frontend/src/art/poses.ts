import { angle, bone, cached, curve, ellipse, joint, line, mix, place, type Point } from './paths'
import { lay, type Laid } from './stitch'

export const POSES = ['push', 'press', 'pull', 'squat', 'hinge', 'lunge', 'core', 'walk', 'stretch', 'rest'] as const
export type Pose = (typeof POSES)[number]
export type Hair = 'short' | 'bun'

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
  hair: Hair
  /** Stone weights of a long jumper. */
  stones?: readonly Point[]
  /** Something to lean on. */
  block?: string
  band?: string
  weights?: readonly Point[]
}

/** Narrow versions keep long poses readable in a small day of the week. */
export type PoseShape = Pose | 'jump' | 'pushNarrow' | 'coreNarrow' | 'restLean'

const JOINTS: Record<PoseShape, Joints> = {
  // The long jumper of the logo, for the loading screen.
  jump: { hip: [-20, 74], shoulder: [-13, 47], head: [-3, 33], turn: 10, nearFoot: [[-1, 95], [9, 98]], farFoot: [[6, 94], [16, 97]], nearHand: [[14, 43], 1], farHand: [[20, 38], 1], hair: 'short', stones: [[19, 43], [26, 37]] },
  push: { hip: [-4, 76], shoulder: [23, 68], head: [37, 62], turn: 14, nearFoot: [[-46, 90], [-43, 98]], farFoot: [[-42, 90], [-38, 98]], nearHand: [[25, 96.5]], farHand: [[31, 96], -1], hair: 'short' },
  pushNarrow: { hip: [-4, 57], shoulder: [9, 32], head: [16, 18], turn: 16, nearFoot: [[-22, 94], [-14, 98]], farFoot: [[-18, 93], [-10, 97]], nearHand: [[25, 54], 1], farHand: [[30, 54], 1], hair: 'short', block: 'M20,57.5C25,56.5 31,57 36,57.5C36.8,70 35.5,85 36.3,99H20.3C19.5,85 20.8,70 20,57.5Z' },
  press: { hip: [0, 54], shoulder: [0, 26], head: [2, 11], turn: -6, nearFoot: [[-6, 95], [3, 98]], farFoot: [[7, 95], [16, 97]], nearHand: [[-11, 0], 1], farHand: [[17, 0], -1], hair: 'short', weights: [[-11, -2], [17, -2]] },
  pull: { hip: [0, 54], shoulder: [0, 26], head: [2, 11], turn: -8, nearFoot: [[-5, 96], [4, 98]], farFoot: [[6, 95], [15, 97]], nearHand: [[-9, 0]], farHand: [[14, 0], -1], hair: 'short', band: 'M-9,0Q3,-6 14,0' },
  squat: { hip: [-13, 70], shoulder: [-2, 44], head: [2, 30], nearFoot: [[-1, 96], [9, 98]], farFoot: [[3, 95], [13, 97]], nearHand: [[25, 46]], farHand: [[27, 43]], hair: 'bun' },
  hinge: { hip: [-13, 57], shoulder: [11, 43], head: [24, 35], turn: 16, nearFoot: [[-5, 96], [4, 98]], farFoot: [[-1, 95], [8, 97]], nearHand: [[10, 71]], farHand: [[15, 70]], hair: 'short', weights: [[11, 73]] },
  lunge: { hip: [-2, 64], shoulder: [-1, 36], head: [1, 21], nearFoot: [[17, 95], [26, 97]], farFoot: [[-27, 93], [-22, 98], -1], nearHand: [[1, 60]], farHand: [[5, 60]], hair: 'short' },
  core: { hip: [-4, 82], shoulder: [22, 78], head: [36, 71], turn: 12, nearFoot: [[-46, 91], [-43, 98]], farFoot: [[-42, 91], [-38, 98]], nearHand: [[36, 95.5], 1], farHand: [[40, 95], 1], hair: 'bun' },
  coreNarrow: { hip: [-5, 91], shoulder: [-18, 66], head: [-18, 51], turn: -8, nearFoot: [[21, 72], [28, 66]], farFoot: [[24, 70], [31, 64]], nearHand: [[8, 72], -1], farHand: [[11, 71], -1], hair: 'bun' },
  walk: { hip: [0, 54], shoulder: [1, 26], head: [3, 11], nearFoot: [[13, 94], [22, 95]], farFoot: [[-15, 92], [-9, 98]], nearHand: [[-9, 50]], farHand: [[15, 46]], hair: 'bun' },
  stretch: { hip: [-3, 55], shoulder: [4, 28], head: [10, 14], turn: 14, nearFoot: [[-10, 95], [-1, 98]], farFoot: [[7, 95], [16, 97]], nearHand: [[-6, 50], 1], farHand: [[27, 7], -1], hair: 'bun' },
  rest: { hip: [-8, 92], shoulder: [-13, 64], head: [-10, 49], turn: -6, nearFoot: [[13, 96], [22, 98]], farFoot: [[18, 95], [26, 97]], nearHand: [[10, 76], -1], farHand: [[12, 77], -1], hair: 'bun' },
  restLean: { hip: [-3, 92], shoulder: [-13, 66], head: [-13, 50], turn: -12, nearFoot: [[24, 96], [29, 90]], farFoot: [[18, 96], [27, 97]], nearHand: [[-22, 92]], farHand: [[-19, 92]], hair: 'short' },
}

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

/** What a part of the drawing is made of. The dress of the person gives the colour. */
export type Cloth = 'shoe' | 'sock' | 'hose' | 'vest' | 'sleeve' | 'sash' | 'headband' | 'skin' | 'hair' | 'block' | 'iron' | 'stone'
export interface Part extends Laid {
  cloth: Cloth
}

const LEG = [22, 21] as const
const ARM = [14.5, 14] as const

const build = (name: PoseShape) => {
  const p = JOINTS[name]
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
    eye: onHead(ellipse(4.3, -1.3, 1.1, 1.1, 8)),
    /** Where loose threads hang on a day that was missed. */
    loose: [on(0.4, 0), mix(p.nearFoot[0], hip, 0.45)] as const,
    box: { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) },
  }
}
const built = cached(build)

/** Shape and size of one pose. Feet stand near y = 98. */
export const poseShape = (name: PoseShape) => built(name)

/** The pose with its threads. gap is the distance between threads, so a small person does not get too many. */
export const stitchedPose = cached((name: PoseShape, gap: number): Part[] =>
  poseShape(name).parts.map(([cloth, points, degrees], i) => ({ cloth, ...lay(points, degrees, gap, 13, i + 3) })),
)

export const eyeShape = (name: PoseShape) => line(poseShape(name).eye)

/** Where half a person is painted: the middle, or just past the face of someone upright, so the face stays clear. */
export function halfWay(name: PoseShape) {
  const { box, head } = poseShape(name)
  const middle = (box.left + box.right) / 2
  // A standing person keeps the whole face, but never so much that today looks finished.
  const face = head[0] + 9
  const upright = box.bottom - box.top > box.right - box.left
  return upright && face > middle && face < box.left + (box.right - box.left) * 0.72 ? face : middle
}

