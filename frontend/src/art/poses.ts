import { cached, capsule, joint, round, type Point } from './paths'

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
  /** Something to lean on. */
  block?: string
  band?: string
  weights?: readonly Point[]
}

/** Narrow versions keep long poses readable in a small day of the week. */
export type PoseShape = Pose | 'pushNarrow' | 'coreNarrow' | 'restLean'

const JOINTS: Record<PoseShape, Joints> = {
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

export const HEAD = {
  face: 'M-5.6,-2C-5.6,-7 -1,-8.4 2.4,-7.2C5,-6.2 5.4,-3.6 5.5,-2L7.6,1.4L5.9,2.2C6.1,4 5.7,6.2 3.6,6.8C.8,7.6 -3,6.6 -4.6,3Z',
  hair: 'M5.4,-3.6C3.2,-4.2 1.4,-3.4 .6,-1.2C.2,.4 -.4,2 -1.8,3C-3,5.4 -6.2,5 -7,2.4C-8.4,-2.4 -6.6,-8.6 -1,-9.4C3,-10 6,-7.6 5.4,-3.6Z',
  bun: 'M-6.2,-5.4C-7,-9.4 -11.6,-9.8 -12.4,-6.6C-13,-3.6 -9.6,-1.2 -6.6,-2.6Z',
  shine: 'M-5,-6.4C-2,-7.6 1,-7 3,-5.6',
}

const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

/** Short line across a limb or the body, centred on c. */
function across(c: Point, from: Point, to: Point, half: number) {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const n = Math.hypot(dx, dy)
  const q: Point = [(-dy / n) * half, (dx / n) * half]
  return `M${round(c[0] + q[0])},${round(c[1] + q[1])}L${round(c[0] - q[0])},${round(c[1] - q[1])}`
}

function leg(hip: Point, foot: Foot) {
  const knee = joint(hip, foot[0], 22, 21, foot[2] ?? -1)
  return {
    knee,
    skin: capsule(hip, 5.6, knee, 3.9) + capsule(knee, 4.1, foot[0], 2.3) + capsule(foot[0], 2.5, foot[1], 1.5),
    shorts: capsule(hip, 6.5, mix(hip, knee, 0.6), 5.6),
  }
}

function arm(shoulder: Point, hand: Hand) {
  const elbow = joint(shoulder, hand[0], 14.5, 14, hand[1] ?? 1)
  return { elbow, skin: capsule(shoulder, 3.7, elbow, 2.8) + capsule(elbow, 2.9, hand[0], 2.1) }
}

/** All path data for one pose. Feet stand near y = 98. */
export const poseShape = cached((name: PoseShape) => {
  const p = JOINTS[name]
  const { hip, shoulder, head } = p
  const near = leg(hip, p.nearFoot)
  const far = leg([hip[0] + 1, hip[1]], p.farFoot)
  const nearArm = arm(shoulder, p.nearHand)
  const farArm = arm([shoulder[0] + 1.5, shoulder[1]], p.farHand)
  const chest = mix(shoulder, hip, 0.22)
  const stripe = (t: number) => across(mix(hip, shoulder, t + 0.12), hip, shoulder, 5.7 + t * 2)

  const reach: [Point, number][] = [
    [hip, 6.5], [head, 9.5], [near.knee, 4.1], [far.knee, 4.1], [nearArm.elbow, 3], [farArm.elbow, 3],
    [p.nearFoot[1], 1.5], [p.farFoot[1], 1.5], [p.nearFoot[0], 2.5], [p.farFoot[0], 2.5], [p.nearHand[0], 2.5], [p.farHand[0], 2.5],
    ...(p.weights ?? []).map((w): [Point, number] => [w, 6]),
  ]
  return {
    head,
    turn: p.turn ?? 0,
    hair: p.hair,
    shoulder,
    farSkin: farArm.skin + far.skin,
    farShorts: far.shorts,
    nearLeg: near.skin,
    nearShorts: near.shorts,
    nearArm: nearArm.skin,
    neck: capsule(shoulder, 3.2, head, 2.8),
    torso: capsule(chest, 7.6, hip, 5.9) + capsule(shoulder, 5.2, chest, 7.6),
    hem: across(mix(hip, near.knee, 0.72), hip, near.knee, 5.2),
    belt: stripe(0.05),
    stripes: stripe(0.45) + stripe(0.62),
    block: p.block,
    band: p.band,
    weights: p.weights ?? [],
    box: {
      left: Math.min(...reach.map(([q, r]) => q[0] - r)),
      right: Math.max(p.block ? 37 : 0, ...reach.map(([q, r]) => q[0] + r)),
      top: Math.min(...reach.map(([q, r]) => q[1] - r)),
      bottom: 99.5,
    },
  }
})

/** Where half a person is painted: the middle, or just past the face of someone upright, so the face stays clear. */
export function halfWay(name: PoseShape) {
  const { box, head } = poseShape(name)
  const middle = (box.left + box.right) / 2
  return box.bottom - box.top > box.right - box.left ? Math.max(middle, head[0] + 9) : middle
}

export type PoseGeometry = ReturnType<typeof poseShape>
