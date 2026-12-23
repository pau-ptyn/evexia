/** A made-up person in 3D, seen through a simple camera. Used only by tests: it shows the logic works, not that real people are counted right. */
import type { Point } from '../types'

type Vec = [x: number, y: number, z: number] // metres: x to the person's left, y up, z the way the person faces
type Body = Map<number, Vec>
export type Pose = (seconds: number) => Body
export type View = {
  yaw?: number // 0 is seen from the front, 90 from the side
  size?: number // how much of the picture height 1.7 m fills
  aspect?: number
  cameraHeight?: number
  noise?: number // jitter of each point, as a share of the 1.7 m height
  shift?: (seconds: number) => number // sideways, in metres
  roll?: number // degrees that the phone is turned sideways
}

const rad = (deg: number) => (deg * Math.PI) / 180
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
/** 0 at the start, 1 in the middle, 0 at the end. */
export const wave = (t: number, period: number) => (1 - Math.cos((2 * Math.PI * t) / period)) / 2

export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Leg = { thigh: number; shin: number } // degrees from vertical
/** Legs from the ground up. The hips follow the first leg, the second foot hangs from the hips. */
function upright(first: Leg, second: Leg, lean: number, elbow: number, thighLength = 0.42): Body {
  const body: Body = new Map()
  const down = (l: Leg): [Vec, Vec] => [
    [0, -thighLength * Math.cos(rad(l.thigh)), thighLength * Math.sin(rad(l.thigh))],
    [0, -0.42 * Math.cos(rad(l.shin)), -0.42 * Math.sin(rad(l.shin))],
  ]
  const [t1, s1] = down(first)
  const hipY = 0.08 - t1[1] - s1[1]
  const hipZ = -t1[2] - s1[2]
  for (const [side, x, leg] of [[0, 1, first], [1, -1, second]] as const) {
    const hip: Vec = [x * 0.1, hipY, hipZ]
    const [t, s] = down(leg)
    const knee = add(hip, [x * 0.03, t[1], t[2]])
    const ankle = add(knee, s)
    const shoulder = add(hip, [x * 0.08, 0.5 * Math.cos(rad(lean)), 0.5 * Math.sin(rad(lean))])
    const elbowAt = add(shoulder, [x * 0.05, -0.28, 0])
    const wrist = add(elbowAt, [x * 0.02, 0.25 * Math.cos(rad(elbow)), 0.25 * Math.sin(rad(elbow))])
    body.set(23 + side, hip).set(25 + side, knee).set(27 + side, ankle)
    body.set(29 + side, add(ankle, [0, -0.05, -0.04])).set(31 + side, add(ankle, [0, -0.05, 0.15]))
    body.set(11 + side, shoulder).set(13 + side, elbowAt).set(15 + side, wrist)
  }
  return body
}

export const squatAt = (depth: number, thigh = 82, thighLength = 0.42) => {
  const leg = { thigh: 3 + (thigh - 3) * depth, shin: 2 + thigh * 0.33 * depth }
  return upright(leg, leg, 3 + 35 * depth, 170, thighLength)
}
export const standing = (elbow = 170) => upright({ thigh: 2, shin: 2 }, { thigh: 2, shin: 2 }, 2, elbow)
export const seated = (down: number) => {
  const leg = { thigh: 3 + 82 * down, shin: 2 + 6 * down }
  return upright(leg, leg, 3 + 5 * down, 100)
}
export const walking = (t: number, lift = 30) => {
  const swing = Math.sin(2 * Math.PI * t * 0.9)
  const free = { thigh: 5 + lift * Math.abs(swing), shin: 5 + 35 * Math.abs(swing) }
  const planted = { thigh: 4, shin: 5 }
  // Which leg holds the weight changes, so rebuild with the planted leg first and swap sides.
  const body = upright(planted, free, 4, 160)
  if (swing > 0) return body
  const other: Body = new Map()
  for (const [i, [x, y, z]] of body) other.set(i % 2 ? i + 1 : i - 1, [-x, y, z])
  return other
}

/** Hands and feet stay on the floor. flare: 0 has the elbows along the body, 90 straight out. */
export function pushUpAt(depth: number, elbow = 75, flare = 40): Body {
  const body: Body = new Map()
  const angle = 172 - (172 - elbow) * depth
  const [upper, fore] = [0.29, 0.26]
  const height = Math.sqrt(upper ** 2 + fore ** 2 - 2 * upper * fore * Math.cos(rad(angle)))
  const along = (upper ** 2 - fore ** 2 + height ** 2) / (2 * height)
  const out = Math.sqrt(Math.max(0, upper ** 2 - along ** 2))
  const back = Math.sqrt(1.4 ** 2 - (height - 0.02) ** 2)
  for (const [side, x] of [[0, 1], [1, -1]] as const) {
    const shoulder: Vec = [x * 0.18, 0.06 + height, 0.7]
    const at = (share: number, wide: number): Vec => [x * wide, shoulder[1] - (height - 0.02) * share, 0.7 - back * share]
    body.set(11 + side, shoulder).set(15 + side, [x * 0.2, 0.06, 0.7])
    body.set(13 + side, add(shoulder, [x * out * Math.sin(rad(flare)), -along, -out * Math.cos(rad(flare))]))
    body.set(23 + side, at(0.38, 0.1)).set(25 + side, at(0.69, 0.1)).set(27 + side, at(1, 0.1))
    body.set(29 + side, at(1.02, 0.1)).set(31 + side, at(1, 0.1))
  }
  return body
}

/** Only the chest goes up and down. The hips and knees stay on the floor, the hands are ahead of the shoulders. */
export function chestUpAt(depth: number): Body {
  const body: Body = new Map()
  const lift = rad(32 - 27 * depth)
  const [y, z] = [0.12 + 0.53 * Math.sin(lift), 0.17 + 0.53 * Math.cos(lift)]
  const [dy, dz] = [y - 0.06, 1.04 - z]
  const reach = Math.hypot(dy, dz)
  const out = Math.sqrt(Math.max(0, 0.275 ** 2 - (reach / 2) ** 2))
  for (const [side, x] of [[0, 1], [1, -1]] as const) {
    body.set(11 + side, [x * 0.18, y, z]).set(15 + side, [x * 0.2, 0.06, 1.04])
    body.set(13 + side, [x * 0.2, y - dy / 2 + (out * dz) / reach, z + dz / 2 + (out * dy) / reach])
    body.set(23 + side, [x * 0.1, 0.12, 0.17]).set(25 + side, [x * 0.1, 0.07, -0.27]).set(27 + side, [x * 0.1, 0.06, -0.7])
  }
  return body
}
/** A push-up on the knees, with the lower legs on the floor. */
export function kneePushUpAt(depth: number): Body {
  const body = pushUpAt(depth)
  for (const side of [0, 1]) {
    const [x, y, z] = body.get(11 + side)!
    const back = Math.sqrt(0.95 ** 2 - (y - 0.06) ** 2)
    const wide = x * 0.55
    body.set(23 + side, [wide, y - (y - 0.06) * 0.55, z - back * 0.55]).set(25 + side, [wide, 0.06, z - back]).set(27 + side, [wide, 0.06, z - back - 0.42])
  }
  return body
}

type Plank = { hips?: number; arm?: number; knees?: boolean; flat?: boolean; forward?: number; torso?: number }
/** On the forearms, or on straight arms with arm 0.55. hips moves them up or down, forward puts the elbows ahead of the shoulders, both in metres. */
export function plankAt({ hips = 0, arm = 0.29, knees = false, flat = false, forward = 0, torso = 0.52 }: Plank = {}): Body {
  const body: Body = new Map()
  const shoulderY = flat ? 0.14 : 0.05 + arm
  for (const [side, x] of [[0, 1], [1, -1]] as const) {
    const ankleY = flat ? 0.06 : 0.1
    const kneeY = flat || knees ? 0.06 : ankleY + (shoulderY - ankleY) * 0.31
    const hipY = (flat ? 0.1 : knees ? kneeY + (shoulderY - kneeY) * 0.45 : ankleY + (shoulderY - ankleY) * 0.62) + hips
    const front = 0.18 + torso
    body.set(11 + side, [x * 0.18, shoulderY, front]).set(23 + side, [x * 0.1, hipY, 0.18])
    body.set(25 + side, [x * 0.1, kneeY, -0.24]).set(27 + side, [x * 0.1, ankleY, -0.66])
    body.set(13 + side, [x * 0.2, flat ? 0.05 : 0.05 + arm - Math.min(arm, 0.29), front + forward]).set(15 + side, [x * 0.2, 0.05, front + forward + (arm > 0.4 ? 0 : 0.25)])
    body.set(29 + side, [x * 0.1, 0.08, -0.7]).set(31 + side, [x * 0.1, 0.03, -0.64])
  }
  return body
}
/** Hands on a wall or a high table, the body straight and leaning. */
export function leaningAt(degrees: number): Body {
  const body: Body = new Map()
  const at = (up: number, x: number): Vec => [x, 0.1 + up * Math.sin(rad(degrees)), up * Math.cos(rad(degrees)) - 0.6]
  for (const [side, x] of [[0, 1], [1, -1]] as const) {
    const shoulder = at(1.36, x * 0.18)
    body.set(11 + side, shoulder).set(23 + side, at(0.84, x * 0.1)).set(25 + side, at(0.42, x * 0.1)).set(27 + side, at(0, x * 0.1))
    body.set(13 + side, add(shoulder, [0, -0.2, 0.2])).set(15 + side, add(shoulder, [0, -0.38, 0.38]))
  }
  return body
}
/** Chest towards x, one arm on the floor. Seen best with yaw 90. */
export function sidePlankAt(hips = 0): Body {
  const body: Body = new Map()
  for (const [side, up] of [[0, 0], [1, 1]] as const) {
    body.set(11 + side, [0, 0.36 + up * 0.36, 0.7]).set(23 + side, [0, 0.24 + up * 0.2 + hips, 0.18])
    body.set(25 + side, [0, 0.17 + up * 0.12 + hips / 2, -0.24]).set(27 + side, [0, 0.07 + up * 0.08, -0.66])
    body.set(13 + side, [0, up ? 0.98 : 0.05, 0.7]).set(15 + side, up ? [0, 1.2, 0.7] : [0.25, 0.05, 0.7])
    body.set(29 + side, [0, 0.06 + up * 0.08, -0.7]).set(31 + side, [0.1, 0.06 + up * 0.08, -0.7])
  }
  return body
}

export function see(body: Body, view: View, seconds: number, next: () => number): Point[] {
  const { yaw = 90, size = 0.75, aspect = 0.75, cameraHeight = 0.8, noise = 0.006, shift = () => 0, roll = 0 } = view
  const distance = 3
  const focal = (size * distance) / 1.7
  const shoulders = [body.get(11)!, body.get(12)!]
  const nose: Vec = [0, shoulders[0][1] + 0.2, shoulders[0][2] + 0.1]
  const gauss = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()) * noise * size
  return Array.from({ length: 33 }, (_, i) => {
    const [x, y, z] = body.get(i) ?? (i < 11 ? nose : body.get(i % 2 ? 15 : 16)!)
    const right = x * Math.cos(rad(yaw)) - z * Math.sin(rad(yaw)) + shift(seconds)
    const near = x * Math.sin(rad(yaw)) + z * Math.cos(rad(yaw))
    const far = i >= 11 && (i % 2 === 0) && yaw > 60
    const [across, down] = [(focal * right) / (distance - near), (-focal * (y - cameraHeight)) / (distance - near)]
    return {
      x: 0.5 + (across * Math.cos(rad(roll)) - down * Math.sin(rad(roll))) / aspect + gauss() / aspect,
      y: 0.5 + across * Math.sin(rad(roll)) + down * Math.cos(rad(roll)) + gauss(),
      z: 0,
      visibility: far ? 0.35 : 0.95,
    }
  })
}
