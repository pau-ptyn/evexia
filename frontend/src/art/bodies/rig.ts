/** Draws a person with natural proportions from the places of the joints. A standing person is about 100 units tall and stands on y = 98. */
import { angle, bone, curve, ellipse, joint, mix, place, type Point } from '../paths'

/** What a part of the drawing is made of. The dress of the person gives the colour. */
export type Cloth = 'shoe' | 'sock' | 'hose' | 'vest' | 'sleeve' | 'sash' | 'headband' | 'skin' | 'hair' | 'block' | 'iron' | 'stone'

/** ankle, toe, and where the knee goes: 0 for a straight leg, 1 or -1 for the side it bends to, or its exact place for a leg that points at or away from us. */
export type Foot = readonly [ankle: Point, toe: Point, knee?: 0 | 1 | -1 | Point]
/** wrist and elbow, in the same way. The hand follows the lower arm, or `degrees` when it rests on something. */
export type Hand = readonly [wrist: Point, elbow?: 0 | 1 | -1 | Point, degrees?: number]
export type Shape = readonly [cloth: Cloth, points: readonly Point[]]

/** Side view: the person looks to the right. Front view: near is on the left of the picture, far on the right. */
export interface Body {
  view?: 'side' | 'front'
  hip: Point
  shoulder: Point
  head: Point
  /** Turns the head, in degrees. 0 looks straight to the right, 90 at the floor, -90 at the ceiling. */
  turn?: number
  /** Rounds the back: units to the back of the person, minus for an arch. */
  bend?: number
  near: { foot: Foot; hand: Hand }
  far: { foot: Foot; hand: Hand }
  hair: 'short' | 'bun'
  /** Hands closed around something. */
  fists?: boolean
  /** Things behind the person, such as a bench. */
  behind?: readonly Shape[]
  /** Things between the far and the near arm, such as a bar in both hands. */
  between?: readonly Shape[]
  /** Things in front of everything, such as a dumbbell in the near hand. */
  over?: readonly Shape[]
  /** A stretched band or a cable, as an svg path. */
  band?: string
}

/** Lengths of the bones. */
export const LEG = [23.5, 22.5] as const
export const ARM = [15.5, 14] as const

const FORM = {
  thigh: [[-0.1, 3, 4.4], [0.06, 5.4, 6.4], [0.28, 6, 5.8], [0.6, 4.7, 4.2], [0.86, 3.6, 3.1], [1.02, 3.4, 2.9], [1.1, 1.8, 1.6]],
  shin: [[-0.08, 2, 1.6], [0.03, 3.3, 2.7], [0.16, 2.9, 3.9], [0.32, 2.6, 4.5], [0.56, 2.1, 3.2], [0.8, 1.6, 1.8], [1, 1.6, 1.8], [1.05, 1.2, 1.3]],
  upper: [[-0.14, 2, 2.2], [0.03, 3.8, 3.9], [0.3, 3.7, 3.8], [0.62, 2.9, 2.9], [0.9, 2.4, 2.5], [1.06, 1.6, 1.8]],
  sleeve: [[-0.16, 2.4, 2.6], [0.03, 4.4, 4.5], [0.3, 4.5, 4.5], [0.5, 4.4, 4.4], [0.56, 3.2, 3.2]],
  fore: [[-0.08, 1.5, 1.6], [0.05, 2.4, 2.4], [0.26, 2.7, 2.5], [0.6, 2, 1.8], [0.95, 1.4, 1.4], [1.05, 1.1, 1.1]],
  neck: [[-0.1, 3, 3.2], [0.5, 2.6, 2.7], [1.1, 2.7, 2.7]],
  torso: [[-0.09, 2.2, 2.8], [0.02, 4.6, 5.6], [0.14, 6.9, 7], [0.32, 7.9, 6.9], [0.55, 6.4, 5.6], [0.72, 5.6, 5.3], [0.88, 5.8, 6.4], [1.02, 5.3, 6.9], [1.1, 2.6, 4]],
  chest: [[-0.1, 4, 4], [-0.02, 9, 9], [0.1, 10.8, 10.8], [0.3, 9.6, 9.6], [0.55, 7.6, 7.6], [0.7, 7.2, 7.2], [0.88, 8.4, 8.4], [1.02, 8.8, 8.8], [1.1, 5, 5]],
} as const
const SHOE: Point[] = [[-2, -2.6], [-3.6, 0.2], [-3.8, 2.4], [-2.6, 3.6], [3, 3.2], [7.6, 3.9], [10.8, 3.8], [11.6, 2.6], [10, 1.2], [6, -0.8], [2.2, -2.9]]
const HAND: Point[] = [[-1.4, -1.4], [1.8, -1.9], [3.8, -2.9], [4.8, -2.3], [4.2, -1.2], [7.4, -0.8], [8.2, 0.2], [7, 1.3], [3, 1.8], [-1.2, 1.4]]
const FIST: Point[] = [[-1.4, -1.5], [1.2, -2.4], [3.6, -2.3], [4.6, -0.5], [4.1, 1.7], [1.7, 2.4], [-1.2, 1.5]]
const FACE: Point[] = [[-1, 7], [-5, 5], [-7.6, 1], [-8, -3.4], [-5.6, -7.4], [-1, -9], [3, -8.2], [5.4, -5.8], [6.3, -3], [7.4, -0.6], [9.1, 1.6], [8.7, 2.4], [7, 2.6], [7.6, 3.6], [6.8, 4.2], [7.4, 5], [6.6, 5.8], [6.6, 7.4], [5, 8.6], [2.4, 8.2]]
const HAIR: Point[] = [[5.4, -5.8], [3, -8.4], [-1, -9.4], [-5.8, -7.8], [-8.6, -3.4], [-8.4, 1.4], [-7, 4], [-4.6, 5], [-3.4, 3], [-2.4, 0.4], [0.4, -0.8], [1, -3.6], [3.4, -4.4]]
/** A tied tail that hangs from the back of the head. */
const TAIL: Point[] = [[-6.4, -6.4], [-9.6, -7.4], [-13, -4.4], [-14.6, 1], [-14, 7], [-12.6, 10.4], [-11.4, 6], [-10.4, 1], [-8.4, -1.8]]
const HEADBAND: Point[] = [[-9, 0], [-8.6, -2.2], [-3.2, -8.6], [5.6, -8], [6, -5.6], [-2.4, -6], [-6.8, -0.8]]
const FRONT_FACE = ellipse(0, 0, 6.6, 8.8, 20)
const FRONT_HAIR: Point[] = [[-7.2, 0.6], [-7.8, -5], [-4.4, -9.8], [0, -10.6], [4.4, -9.8], [7.8, -5], [7.2, 0.6], [6, -3], [3, -5.6], [-3, -5.6], [-6, -3]]
const FRONT_TAIL: Point[] = [[5, -7], [9.4, -7.4], [11.6, -2], [11.4, 5], [9.8, 9.6], [8.4, 4], [7, -1]]
const FRONT_BAND: Point[] = [[-7.6, -2.8], [-6.6, -6.2], [0, -7.8], [6.6, -6.2], [7.6, -2.8], [5.6, -4.4], [0, -5.6], [-5.6, -4.4]]
const HEAD = 0.76

// Things to use with an exercise

/** A bar, plank or leg of furniture between two points. */
export function beam([ax, ay]: Point, [bx, by]: Point, thick: number): Point[] {
  const l = Math.hypot(bx - ax, by - ay) || 1
  const [x, y] = [(-(by - ay) / l) * (thick / 2), ((bx - ax) / l) * (thick / 2)]
  return [[ax + x, ay + y], [bx + x, by + y], [bx - x, by - y], [ax - x, ay - y]]
}
export const disc = (x: number, y: number, r: number) => ellipse(x, y, r, r, 20)
const WEIGHT: Point[] = [[-6.4, -3.8], [-3.2, -3.8], [-3.2, -1.2], [3.2, -1.2], [3.2, -3.8], [6.4, -3.8], [6.4, 3.8], [3.2, 3.8], [3.2, 1.2], [-3.2, 1.2], [-3.2, 3.8], [-6.4, 3.8]]
export const dumbbell = (x: number, y: number, degrees = 0): Shape => ['iron', place(WEIGHT, x, y, 1, degrees)]
/** A flat bench or box: left, right and the height of its top. */
export const bench = (left: number, right: number, top: number): Shape[] => [
  ['iron', beam([left + 5, top + 2], [left + 5, 98.6], 2.6)],
  ['iron', beam([right - 5, top + 2], [right - 5, 98.6], 2.6)],
  ['block', curve([[left, top], [right, top], [right, top + 4.6], [left, top + 4.6]], true, 2)],
]
/** A solid step. */
export const box = (left: number, right: number, top: number): Shape => ['block', [[left, top], [right, top], [right, 99], [left, 99]]]

export type Drawn = [cloth: Cloth, points: Point[], degrees: number]

export function drawBody(p: Body) {
  const front = p.view === 'front'
  const { hip, shoulder, head, turn = 0, bend = 0 } = p
  const length = Math.hypot(hip[0] - shoulder[0], hip[1] - shoulder[1]) || 1
  const top = mix(shoulder, hip, -4 / length)
  const spine = angle(top, hip)
  // To the front of a person who looks to the right.
  const ahead: Point = [(hip[1] - top[1]) / (length + 4), -(hip[0] - top[0]) / (length + 4)]
  const on = (t: number, k: number): Point => {
    const q = mix(top, hip, t)
    const out = k - bend * 4 * Math.max(0, t * (1 - t))
    return [q[0] + ahead[0] * out, q[1] + ahead[1] * out]
  }
  const trunk = (rows: readonly (readonly [number, number, number])[]) =>
    curve([...rows.map(([t, a]) => on(t, a)), ...[...rows].reverse().map(([t, , b]) => on(t, -b))], true, 3)
  const onHead = (points: readonly Point[]) => place(points, head[0], head[1], HEAD, turn)
  const parts: Drawn[] = []

  const leg = ([ankle, toe, side = -1]: Foot, from: Point) => {
    const knee = side === 0 ? mix(from, ankle, 0.51) : typeof side === 'number' ? joint(from, ankle, LEG[0], LEG[1], side) : side
    const points = angle(ankle, toe)
    const flip = Math.cos((points * Math.PI) / 180) < -0.2 && ankle[1] > 60
    const shoe = place(curve(SHOE, true, 3), 0, 0, front ? 0.66 : 0.82, flip ? 180 - points - 14 : points - 14).map(([x, y]): Point => [ankle[0] + (flip ? -x : x), ankle[1] + y])
    parts.push(
      ['shoe', shoe, 90],
      ['hose', bone(knee, ankle, FORM.shin), angle(knee, ankle) + 90],
      ['hose', bone(from, knee, FORM.thigh), angle(from, knee) + 90],
    )
  }
  const arm = ([wrist, side = 1, degrees]: Hand, from: Point) => {
    const elbow = side === 0 ? mix(from, wrist, 0.52) : typeof side === 'number' ? joint(from, wrist, ARM[0], ARM[1], side) : side
    const along = angle(elbow, wrist)
    parts.push(
      ['skin', place(curve(p.fists ? FIST : HAND, true, 3), wrist[0], wrist[1], 0.9, degrees ?? along), along],
      ['skin', bone(elbow, wrist, FORM.fore), along + 90],
      ['skin', bone(from, elbow, FORM.upper), angle(from, elbow) + 90],
      ['sleeve', bone(from, elbow, FORM.sleeve), angle(from, elbow) + 90],
    )
  }
  const things = (shapes: readonly Shape[] = []) => shapes.forEach(([cloth, points]) => parts.push([cloth, [...points], cloth === 'iron' ? 90 : 0]))

  const hips = front ? [on(0.98, 4.4), on(0.98, -4.4)] : [hip, [hip[0] + 1.6, hip[1]] as Point]
  const shoulders = front ? [on(0.09, 8.6), on(0.09, -8.6)] : [shoulder, [shoulder[0] + 1.6, shoulder[1]] as Point]
  // In the front view "ahead" points to the right of the picture, so near takes the second one.
  const [nearHip, farHip] = front ? [hips[1], hips[0]] : hips
  const [nearShoulder, farShoulder] = front ? [shoulders[1], shoulders[0]] : shoulders

  things(p.behind)
  leg(p.far.foot, farHip)
  if (!front) arm(p.far.hand, farShoulder)
  things(front ? [] : p.between)
  if (front) leg(p.near.foot, nearHip)
  const chin = onHead([front ? [0, 6] : [-1.6, 4.6]])[0]
  parts.push(['skin', bone(on(0.08, 0), chin, FORM.neck), spine + 90])
  if (!front) leg(p.near.foot, nearHip)
  parts.push(['vest', trunk(front ? FORM.chest : FORM.torso), spine + 90])
  const bun = parts.length
  if (front) {
    parts.push(['hair', onHead(curve(FRONT_TAIL, true, 3)), 40], ['skin', onHead(FRONT_FACE), 0], ['hair', onHead(curve(FRONT_HAIR, true, 2)), 60], ['headband', onHead(FRONT_BAND), 80])
  } else {
    parts.push(['hair', onHead(curve(TAIL, true, 3)), 40], ['skin', onHead(curve(FACE, true, 2)), 0], ['hair', onHead(curve(HAIR, true, 2)), 60], ['headband', onHead(HEADBAND), 80])
  }
  if (front) {
    arm(p.far.hand, farShoulder)
    things(p.between)
  }
  arm(p.near.hand, nearShoulder)
  things(p.over)

  const all = parts.filter((_, i) => i !== bun || p.hair === 'bun').flatMap(([, points]) => points)
  const xs = all.map((q) => q[0])
  const ys = all.map((q) => q[1])
  return {
    parts, bun, head, hair: p.hair, band: p.band,
    chest: on(0.34, 0.4),
    eyes: front ? [onHead(ellipse(-2.6, 0.4, 0.9, 1.1, 8)), onHead(ellipse(2.6, 0.4, 0.9, 1.1, 8))] : [onHead(ellipse(4.3, -1.3, 1, 1.1, 8))],
    /** Where loose threads hang on a day that was missed. */
    loose: [on(0.4, 0), mix(p.near.foot[0], hip, 0.45)] as const,
    box: { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) },
  }
}
