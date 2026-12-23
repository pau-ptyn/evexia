// Every person here is made up. These tests check the logic, not how well it times real people.
import { describe, expect, test } from 'vitest'
import { leaningAt, plankAt, pushUpAt, random, see, sidePlankAt, squatAt, standing, wave, type Pose, type View } from './fixtures/skeleton'
import { createHold } from './hold'
import type { HoldExercise, HoldState, Point } from './types'

type Run = View & { fps?: number; seconds: number; seed?: number; edit?: (points: Point[], t: number, frame: number) => Point[] | null }
function run(exercise: HoldExercise, pose: Pose, { fps = 20, seconds, seed = 1, edit = (p) => p, aspect = 1.6, cameraHeight = 0.4, size = 0.9, ...rest }: Run) {
  const next = random(seed)
  const timer = createHold(exercise)
  const view = { ...rest, aspect, cameraHeight, size }
  const states: HoldState[] = []
  for (let frame = 0; frame <= seconds * fps; frame++) {
    const t = frame / fps
    states.push(timer.push(edit(see(pose(t), view, t, next), t, frame), 1000 + t * 1000, aspect))
  }
  return { held: states.at(-1)!.ms / 1000, last: states.at(-1)!, hints: new Set(states.map((s) => s.hint)), states }
}
/** The far arm and leg are hidden from the side; a side plank shows both. */
const allSeen = (points: Point[]) => points.map((p) => ({ ...p, visibility: 0.95 }))

describe('plank', () => {
  test.each([[8, 0.29], [15, 0.29], [30, 0.29], [15, 0.55]])('times a hold at %i frames a second, arm %f', (fps, arm) => {
    for (let seed = 1; seed <= 5; seed++) {
      const { held } = run('plank', () => plankAt({ arm }), { fps, seconds: 20, seed })
      expect(held).toBeGreaterThan(19.5)
      expect(held).toBeLessThanOrEqual(20.01)
    }
  })
  test('works from the other side, and with a phone on the floor', () => {
    expect(run('plank', () => plankAt(), { seconds: 10, edit: (p) => p.map((q) => ({ ...q, x: 1 - q.x })) }).held).toBeGreaterThan(9.5)
    expect(run('plank', () => plankAt(), { seconds: 10, cameraHeight: 0.15 }).held).toBeGreaterThan(9.5)
  })
  test('pauses on the knees and goes on after', () => {
    const { held, hints, states } = run('plank', (t) => plankAt({ knees: t >= 5 && t < 12 }), { seconds: 20 })
    expect(hints).toContain('knees_up')
    expect(states[10 * 20].holding).toBe(false)
    expect(held).toBeGreaterThan(12.3)
    expect(held).toBeLessThan(13.6)
  })
  test.each<[string, Pose]>([
    ['lying flat', () => plankAt({ flat: true })],
    ['hips on the floor', () => plankAt({ hips: -0.17 })],
    ['hips high in the air', () => plankAt({ arm: 0.55, hips: 0.35 })],
    ['resting on the knees', () => plankAt({ knees: true })],
    ['standing', () => standing()],
    ['squatting', () => squatAt(1)],
    ['a side plank', () => sidePlankAt()],
  ])('%s does not count', (name, pose) => {
    const up = name === 'standing' || name === 'squatting'
    expect(run('plank', pose, { seconds: 20, ...(up ? { aspect: 0.75, cameraHeight: 0.8, size: 0.75 } : {}), edit: name === 'a side plank' ? allSeen : undefined }).held).toBe(0)
  })
  test('push-ups are not a plank', () => {
    const { held, hints } = run('plank', (t) => pushUpAt(wave(t, 2)), { seconds: 30 })
    expect(held).toBeLessThan(6)
    expect(hints).toContain('hold_still')
  })
  test('going from straight arms to the forearms only pauses it', () => {
    const { held } = run('plank', (t) => plankAt({ arm: t < 10 ? 0.55 : 0.29 }), { seconds: 30 })
    expect(held).toBeGreaterThan(20)
  })
  test('nobody in the picture stops the time, one lost frame does not', () => {
    const gone = run('plank', () => plankAt(), { seconds: 20, edit: (p, t) => (t > 5 && t < 15 ? null : p) })
    expect(gone.held).toBeLessThan(10.5)
    expect(gone.hints).toContain('whole_body')
    expect(run('plank', () => plankAt(), { seconds: 20, edit: (p, _, frame) => (frame % 15 === 14 ? null : p) }).held).toBeGreaterThan(19.4)
  })
  test('a very short hold is not counted', () => {
    expect(run('plank', (t) => plankAt({ flat: t > 0.5 }), { seconds: 5 }).held).toBe(0)
  })
  test('a jump in time is never counted', () => {
    const next = random(1)
    const timer = createHold('plank')
    const push = (ms: number) => timer.push(see(plankAt(), { aspect: 1.6, cameraHeight: 0.4, size: 0.9 }, 0, next), ms, 1.6)
    for (let ms = 0; ms <= 5000; ms += 50) push(ms)
    expect(push(65_000).ms).toBe(5000)
    for (let ms = 65_050; ms <= 70_000; ms += 50) push(ms)
    expect(push(70_050).ms).toBe(10_050)
    expect(push(70_450).ms).toBe(10_450) // a short gap still counts
  })
  test.each([
    ['hips a little low', { hips: -0.045 }],
    ['elbows ahead of the shoulders', { hips: -0.03, forward: 0.12 }],
    ['a long upper body', { hips: -0.03, torso: 0.62 }],
    ['all three', { hips: -0.03, forward: 0.1, torso: 0.6 }],
  ])('an honest forearm plank with %s counts', (_, how) => {
    for (let seed = 1; seed <= 5; seed++) expect(run('plank', () => plankAt(how), { seconds: 20, seed }).held).toBeGreaterThan(19.5)
  })
  test('hips resting on the floor never count, also with the elbows ahead', () => {
    // A hip joint is about 0.1 m above the floor when someone lies on the stomach.
    for (const forward of [0, 0.12]) {
      for (let seed = 1; seed <= 5; seed++) expect(run('plank', () => plankAt({ hips: -0.14, forward }), { seconds: 20, seed }).held).toBe(0)
    }
  })
  test.each([-15, -12, 12, 15])('counts with the phone rolled %i degrees', (roll) => {
    for (const arm of [0.29, 0.55]) expect(run('plank', () => plankAt({ arm }), { seconds: 20, roll }).held).toBeGreaterThan(19.5)
  })
  test.each([-15, 0, 15])('leaning on a wall or standing does not count, phone rolled %i degrees', (roll) => {
    const view = { seconds: 20, roll, aspect: 0.75, cameraHeight: 0.8, size: 0.75 }
    for (const degrees of [55, 65, 75]) expect(run('plank', () => leaningAt(degrees), view).held).toBe(0)
    expect(run('plank', () => standing(), view).held).toBe(0)
  })
  test('broken input is safe', () => {
    const timer = createHold('plank')
    for (const points of [null, [], Array.from({ length: 33 }, () => ({ x: NaN, y: 0, z: 0, visibility: 1 }))]) expect(timer.push(points, 1, 1).ms).toBe(0)
    expect(timer.push(null, NaN, 1).ms).toBe(0)
  })
})

describe('side plank', () => {
  test('times a hold', () => {
    for (let seed = 1; seed <= 5; seed++) expect(run('side_plank', () => sidePlankAt(), { seconds: 20, seed, edit: allSeen }).held).toBeGreaterThan(19.5)
  })
  test('hips on the floor and a normal plank do not count', () => {
    expect(run('side_plank', () => sidePlankAt(-0.18), { seconds: 10, edit: allSeen }).held).toBe(0)
    expect(run('side_plank', () => plankAt(), { seconds: 10, edit: allSeen }).held).toBe(0)
  })
  // Shoulders 11 and 12. The lower side has the odd numbers here.
  const hide = (...parts: number[]) => (points: Point[]) => allSeen(points).map((p, i) => (parts.includes(i) ? { ...p, visibility: 0.2 } : p))
  const HIDDEN: [string, number[]][] = [
    ['the upper arm', [14, 16]],
    ['the lower hip and knee', [23, 25]],
    ['the lower leg', [25, 27]],
    ['the upper leg', [24, 26, 28]],
  ]
  test.each(HIDDEN)('counts with %s hidden', (_, parts) => {
    for (let seed = 1; seed <= 5; seed++) expect(run('side_plank', () => sidePlankAt(), { seconds: 20, seed, edit: hide(...parts) }).held).toBeGreaterThan(19.5)
  })
  test.each(HIDDEN)('leaning on one elbow with the hips down does not count with %s hidden', (_, parts) => {
    for (const hips of [-0.18, -0.14]) {
      for (let seed = 1; seed <= 5; seed++) expect(run('side_plank', () => sidePlankAt(hips), { seconds: 20, seed, edit: hide(...parts) }).held).toBe(0)
    }
  })
  test('needs both shoulders and the arm on the floor', () => {
    for (const parts of [[11], [12], [13, 15]]) {
      const { held, last } = run('side_plank', () => sidePlankAt(), { seconds: 10, edit: hide(...parts) })
      expect(held).toBe(0)
      expect(last.hint).toBe('whole_body')
    }
  })
})
