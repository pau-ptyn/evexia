/**
 * Counts squats and push-ups from body points. Pure: no camera, no clock.
 *
 * The limits below come from common practice and made-up skeletons. They have NOT been tested on real
 * people, apart from one real clip of squats in the browser test.
 */
import type { RepExercise, Hint, Point, RepState } from './types'

/** Joint angles in degrees. Between `down` and `up` nothing changes, so jitter around one limit cannot count. */
const LIMITS = {
  // About 90 is the usual "low enough" knee or elbow angle, and 160 to 170 straight. Both are eased a little for noise.
  squat: { up: 155, half: 145, down: 95 },
  push_up: { up: 150, half: 140, down: 100 },
}
/** A squat takes the shoulders down, lifting a knee does not. Compared with the shin; a made-up squat that is just low enough is about 1.1. */
const SHOULDER_DROP = 0.4
/** At the top of a push-up the hips are this far above the line from hand to knee, compared with the upper body. Lower is lying on the floor. */
const HIP_LIFT = 0.2
const SEEN = 0.5
const SMOOTH_MS = 80
const HOLD_MS = 80 // and never on a single frame
const MIN_REP_MS = 500
const MAX_DOWN_MS = 8000 // longer is a rest or a chair
const LOST_MS = 1000
const HINT_AFTER_MS = 400
const GO_LOWER_MS = 2500

type P = { x: number; y: number }
type Side = { shoulder: number; elbow: number; wrist: number; hip: number; knee: number; ankle: number }
const LEFT: Side = { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27 }
const RIGHT: Side = { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28 }
const NEEDS: Record<RepExercise, (keyof Side)[]> = {
  squat: ['shoulder', 'hip', 'knee', 'ankle'],
  push_up: ['shoulder', 'elbow', 'wrist', 'hip', 'knee'], // feet are often out of the picture
}

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))
const length = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y)
function angle(a: P, b: P, c: P) {
  const turn = Math.abs(Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x)) * (180 / Math.PI)
  return turn > 180 ? 360 - turn : turn
}
/** Follows the straight pose. Falls slowly, because the length also drops at the start of every rep. */
const follow = (from: number, to: number) => from + (to - from) * (to > from ? 0.1 : 0.002)
const inPicture = (p: Point) => p.visibility >= SEEN && p.x > -0.05 && p.x < 1.05 && p.y > -0.05 && p.y < 1.05

export function createCounter(exercise: RepExercise): { push(points: Point[] | null, timeMs: number, aspect: number): RepState } {
  const limit = LIMITS[exercise]
  let state: RepState = { reps: 0, phase: 'unknown', depth: 0, hint: null }
  let last: number | null = null // time of the last frame
  let good: number | null = null // time of the last frame that could be measured
  let smooth = 180
  let side = LEFT
  let hold: { to: 'up' | 'down'; since: number } | null = null
  let leftUp = 0 // last time the joint was straight
  let downAt = 0
  let dipped = false
  let lowerUntil = -Infinity
  let thigh = 1 // thigh length compared with the shin
  let shoulders = 0 // height in the picture, smoothed like the angle
  let topAt = 0 // the same, when last straight
  let arm: number | null = null // shoulder height above the wrist with straight arms

  function forget() {
    state = { ...state, phase: 'unknown', depth: 0 }
    good = hold = arm = null
    dipped = false
    lowerUntil = -Infinity
  }

  /** The knee angle, or null when this is not someone on their feet. */
  function knee(at: (i: number) => P, s: Side): number | null {
    const [shoulder, hip, kneeAt, ankle] = [at(s.shoulder), at(s.hip), at(s.knee), at(s.ankle)]
    const shin = length(kneeAt, ankle)
    const upright = hip.y - shoulder.y > 0.3 * length(hip, shoulder)
    if (!upright || shin === 0 || ankle.y - kneeAt.y < 0.6 * shin) return null
    // From the front a bent knee still looks straight, but the thigh looks shorter. This works from every side.
    const rise = (kneeAt.y - hip.y) / shin
    const flat = angle(hip, kneeAt, ankle)
    if (state.phase === 'up' && flat > 160 && rise > 0.8) thigh = follow(thigh, clamp(rise, 0.85, 1.25))
    return Math.min(flat, clamp(20 + (165 * rise) / thigh, 0, 180))
  }

  /** The elbow angle, or null when the body is not straight and level above the hands. */
  function elbow(at: (i: number) => P, s: Side): number | null {
    const [shoulder, hip, kneeAt, wrist] = [at(s.shoulder), at(s.hip), at(s.knee), at(s.wrist)]
    const level = Math.abs(shoulder.y - kneeAt.y) < 0.85 * Math.abs(shoulder.x - kneeAt.x)
    const height = wrist.y - shoulder.y
    if (!level || angle(shoulder, hip, kneeAt) < 140 || height <= 0) return null
    const flat = angle(shoulder, at(s.elbow), wrist)
    const floor = wrist.x === kneeAt.x ? wrist.y : wrist.y + ((kneeAt.y - wrist.y) * (hip.x - wrist.x)) / (kneeAt.x - wrist.x)
    const lifted = floor - hip.y > HIP_LIFT * length(shoulder, hip)
    if (lifted && flat > 155 && state.phase !== 'down') arm = arm === null ? height : follow(arm, height)
    // Elbows that point at the camera look straight, so the drop of the shoulders counts too.
    const bend = arm === null ? flat : Math.min(flat, clamp(180 - 300 * (1 - height / arm), 0, 180))
    // Only the chest was pushed up: that is no top position, so no rep can start or end here.
    return bend >= limit.up && !lifted ? null : bend
  }

  /** The joint angle in this frame, or why there is none. */
  function measure(points: Point[] | null, aspect: number): { angle: number; shoulder: number; shin: number } | { hint: Hint } {
    const broken = !points || points.length < 33 || !(aspect > 0 && aspect < Infinity) || points.some((p) => !Number.isFinite(p.x + p.y))
    if (broken) return { hint: 'whole_body' }
    const at = (i: number): P => ({ x: points[i].x * aspect, y: points[i].y })
    const seen = (s: Side) => NEEDS[exercise].every((part) => inPicture(points[s[part]]))
    const score = (s: Side) => (seen(s) ? 1 : 0) + Math.min(...NEEDS[exercise].map((part) => points[s[part]].visibility))
    let other = side === LEFT ? RIGHT : LEFT
    if (score(other) > score(side) + 0.15) [side, other] = [other, side]

    const [shoulder, shin] = [at(side.shoulder).y, length(at(side.knee), at(side.ankle))]
    const torso = Math.max(length(at(11), at(23)), length(at(12), at(24)))
    if (!seen(side)) {
      const close = [LEFT, RIGHT].some((s) => inPicture(points[s.shoulder]) && inPicture(points[s.hip])) && torso > 0.3
      return { hint: close ? 'step_back' : 'whole_body' }
    }
    if (exercise === 'push_up') {
      const bend = elbow(at, side)
      if (bend !== null) return { angle: bend, shoulder, shin }
      return { hint: torso < 0.9 * length(at(11), at(12)) ? 'turn_side' : null }
    }
    const bend = knee(at, side)
    if (bend === null) return { hint: null }
    // One bent leg is a step, not a squat.
    const second = seen(other) ? knee(at, other) : null
    return { angle: second === null ? bend : Math.max(bend, second - 25), shoulder, shin }
  }

  function step({ angle: raw, shoulder, shin }: { angle: number; shoulder: number; shin: number }, now: number) {
    const share = good === null ? 1 : 1 - Math.exp((good - now) / SMOOTH_MS)
    smooth += (raw - smooth) * share
    shoulders += (shoulder - shoulders) * share
    good = now
    const to = smooth >= limit.up ? 'up' : smooth <= limit.down ? 'down' : null
    if (to === null) hold = null
    else if (hold?.to !== to) hold = { to, since: now }
    const held = hold !== null && now - hold.since >= HOLD_MS

    let { reps, phase } = state
    if (phase === 'up' && smooth < limit.half) dipped = true
    const dropped = exercise !== 'squat' || shoulders - topAt > SHOULDER_DROP * shin
    if (held && to === 'down' && phase === 'up' && dropped) {
      phase = 'down'
      downAt = hold!.since
    } else if (held && to === 'up') {
      if (phase === 'down' && now - downAt <= MAX_DOWN_MS && hold!.since - leftUp >= MIN_REP_MS) {
        reps++
        lowerUntil = -Infinity
      } else if (phase === 'up' && dipped) lowerUntil = now + GO_LOWER_MS
      phase = 'up'
      dipped = false
      leftUp = now
      topAt = shoulders
    }
    const depth = clamp((limit.up - smooth) / (limit.up - limit.down), 0, 1)
    state = { reps, phase, depth, hint: now < lowerUntil ? 'go_lower' : null }
  }

  return {
    push(points, timeMs, aspect) {
      if (!Number.isFinite(timeMs)) return { ...state }
      if (last !== null && timeMs <= last) {
        if (last - timeMs < LOST_MS) return { ...state }
        forget() // far back: the camera was started again with a new clock
      }
      last = timeMs
      if (good !== null && timeMs - good > LOST_MS) forget()
      const seen = measure(points, aspect)
      if ('angle' in seen) step(seen, timeMs)
      else {
        hold = good !== null && timeMs - good < HINT_AFTER_MS ? hold : null
        if (good === null || timeMs - good >= HINT_AFTER_MS) state = { ...state, hint: seen.hint }
      }
      return { ...state }
    },
  }
}
