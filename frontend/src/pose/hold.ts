/**
 * Times a plank or side plank from body points. The time runs only while the body is really in the position.
 * Pure: no camera, no clock.
 *
 * The limits below come from made-up skeletons. They have NOT been tested on real people, and a video of someone else
 * held in front of the camera can still fool this.
 */
import type { HoldExercise, HoldHint, HoldState, Point } from './types'

/** All lengths are compared with the upper body, so the distance to the phone does not matter. */
const SHOULDER_LIFT = 0.35 // shoulders above the elbow or hand: lower is lying down
/** Hips above the floor. On the forearms, honest hips are often a little low; lying down is about 0.1. */
const HIP_LIFT: Record<HoldExercise, number> = { plank: 0.2, side_plank: 0.3 }
const HIP_WIDTH = 0.6 // compared with the shoulders
const KNEE_DROP = 0.12 // knees below the line from hip to ankle: more is resting on the knees
const LOW_HIPS = 0.3 // with hips lower than this, a smaller drop is already resting on the knees
const LOW_KNEE_DROP = 0.05
const STRAIGHT = 150 // degrees at the hip
const LEVEL = 0.75 // height compared with length: more is standing or leaning. Straight arms are 0.4, and a phone rolled 15 degrees makes that 0.7
const STACKED = 0.35 // one shoulder above the other: a side plank
const MOVED = 0.25 // shoulders went down this much: a push-up
const SEEN = 0.5
const START_MS = 700
const AFTER_MOVE_MS = 3000 // so the top of each push-up is not a plank
/** One bad reading does not stop the time. A longer gap is never counted. */
const GAP_MS = 500
const SMOOTH_MS = 150

type P = { x: number; y: number }
const inPicture = (p: Point) => p.visibility >= SEEN && p.x > -0.05 && p.x < 1.05 && p.y > -0.05 && p.y < 1.05
const length = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y)
const middle = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
/** How high the line from a to b is at this x. */
const lineAt = (a: P, b: P, x: number) => (a.x === b.x ? (a.y + b.y) / 2 : a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x))
function angle(a: P, b: P, c: P) {
  const turn = Math.abs(Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x)) * (180 / Math.PI)
  return turn > 180 ? 360 - turn : turn
}

/** Height of the shoulders in the right position, or why the position is not right. */
function check(exercise: HoldExercise, points: Point[] | null, aspect: number): { height: number } | { hint: HoldHint } {
  const broken = !points || points.length < 33 || !(aspect > 0 && aspect < Infinity) || points.some((p) => !Number.isFinite(p.x + p.y))
  if (broken) return { hint: 'whole_body' }
  const at = (i: number): P => ({ x: points[i].x * aspect, y: points[i].y })
  const seen = (...parts: number[]) => parts.every((i) => inPicture(points[i]))
  const sides = [11, 12].filter((s) => seen(s, s + 2, s + 12, s + 14, s + 16)) // shoulder, elbow, hip, knee, ankle
  if (!sides.length) return { hint: 'whole_body' }

  const both = sides.length === 2
  const best = both ? null : sides[0]
  const joint = (part: number) => (best === null ? middle(at(11 + part), at(12 + part)) : at(best + part))
  const side = exercise === 'side_plank'
  const [hip, knee, ankle] = [joint(12), joint(14), joint(16)]
  // On the side the shoulders are far apart, so it is always the middle of both.
  const shoulder = side ? middle(at(11), at(12)) : joint(0)
  const torso = length(shoulder, hip)
  if (torso === 0) return { hint: 'whole_body' }

  if (Math.abs(shoulder.y - ankle.y) > LEVEL * Math.abs(shoulder.x - ankle.x)) {
    const wide = length(at(11), at(12)) > 0.9 * torso // the head or the feet point at the phone
    return { hint: wide ? 'turn_side' : 'get_down' }
  }
  const stacked = Math.abs(at(11).y - at(12).y) > STACKED * torso
  if (stacked !== side) return { hint: 'get_down' }
  const lower = at(11).y > at(12).y ? 11 : 12
  if (side && !(seen(11, 12) && (seen(lower + 2) || seen(lower + 4)))) return { hint: 'whole_body' }

  // The elbow or hand on the floor is the lowest one.
  const arms = (side ? [11, 12] : sides).flatMap((s) => [s + 2, s + 4].filter((i) => seen(i)).map(at))
  const floor = arms.reduce((low, p) => (p.y > low.y ? p : low))
  const height = (floor.y - shoulder.y) / torso
  // With one hip hidden, the middle of the hips comes from the shoulders. Else an upper hip looks lifted while lying down.
  const hips = side && best !== null ? { x: hip.x, y: hip.y + (shoulder.y - at(best).y) * HIP_WIDTH } : hip
  const hipHeight = (lineAt(floor, ankle, hips.x) - hips.y) / torso
  if (height < SHOULDER_LIFT) return { hint: 'get_down' }
  if ((knee.y - lineAt(hip, ankle, knee.x)) / torso > (hipHeight < LOW_HIPS ? LOW_KNEE_DROP : KNEE_DROP)) return { hint: 'knees_up' }
  if (hipHeight < HIP_LIFT[exercise]) return { hint: 'get_down' }
  if (angle(side && best !== null ? at(best) : shoulder, hip, ankle) < STRAIGHT) return { hint: 'straight' }
  return { height }
}

export function createHold(exercise: HoldExercise): { push(points: Point[] | null, timeMs: number, aspect: number): HoldState } {
  let state: HoldState = { ms: 0, holding: false, hint: null }
  let last: number | null = null // time of the last frame
  let good: number | null = null // time of the last frame in the right position
  let since = 0 // start of this hold
  let smooth = 0 // shoulder height
  let top: number | null = null // the highest since the last real break
  let need = START_MS

  return {
    push(points, timeMs, aspect) {
      if (!Number.isFinite(timeMs) || (last !== null && timeMs <= last)) return { ...state }
      const step = last === null ? 0 : timeMs - last
      last = timeMs
      const gap = good === null ? Infinity : timeMs - good
      const seen = check(exercise, points, aspect)
      let hint: HoldHint = 'hint' in seen ? seen.hint : null
      if ('height' in seen) {
        if (gap > GAP_MS) since = timeMs
        smooth = top === null ? seen.height : smooth + (seen.height - smooth) * (1 - Math.exp(-step / SMOOTH_MS))
        top = Math.max(top ?? 0, smooth)
        if (smooth < top - MOVED) {
          hint = 'hold_still'
          need = AFTER_MOVE_MS
          // Slowly forgets the top, so going from straight arms to the forearms is only a short pause.
          top -= ((top - smooth) * step) / AFTER_MOVE_MS
        }
      }
      if (hint === null) {
        const on = state.holding && gap <= GAP_MS
        const holding = on || timeMs - since >= need
        // The first moment counts too, but only once it was held.
        if (holding) need = START_MS
        if (holding) state = { ms: state.ms + (on ? gap : timeMs - since), holding, hint }
        else state = { ...state, holding, hint }
        good = timeMs
      } else if (hint === 'hold_still') {
        good = null
        state = { ...state, holding: false, hint }
      } else if (gap > GAP_MS) {
        good = null
        if (hint !== 'whole_body') top = null
        state = { ...state, holding: false, hint }
      }
      return { ...state }
    },
  }
}
