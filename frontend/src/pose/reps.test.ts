// Every person here is made up. These tests check the logic, not how well it counts real people.
import { describe, expect, test } from 'vitest'
import { chestUpAt, kneePushUpAt, pushUpAt, random, seated, see, squatAt, standing, walking, wave, type Pose, type View } from './fixtures/skeleton'
import { createCounter } from './reps'
import type { RepExercise, Point, RepState } from './types'

type Run = View & { fps?: number; seconds: number; seed?: number; edit?: (points: Point[], t: number, frame: number) => Point[] | null }

function run(exercise: RepExercise, pose: Pose, { fps = 24, seconds, seed = 1, edit = (p) => p, ...view }: Run, counter = createCounter(exercise), from = 1000) {
  const next = random(seed)
  const states: RepState[] = []
  for (let frame = 0; frame <= seconds * fps; frame++) {
    const t = (frame + (next() - 0.5) * 0.3) / fps
    states.push(counter.push(edit(see(pose(t), view, t, next), t, frame), from + t * 1000, view.aspect ?? 0.75))
  }
  return { reps: states.at(-1)!.reps, last: states.at(-1)!, hints: new Set(states.map((s) => s.hint)), states, counter }
}

/** One second still, then `count` reps, then one second still. */
const reps = (count: number, period: number, at: (depth: number) => ReturnType<Pose>): Pose => (t) =>
  at(t < 1 || t > 1 + count * period ? 0 : wave(t - 1, period))
const squats = (count = 5, period = 2.5, thigh = 82) => reps(count, period, (d) => squatAt(d, thigh))
const pushUps = (count = 5, period = 2, elbow = 75, flare = 40) => reps(count, period, (d) => pushUpAt(d, elbow, flare))
const flat: View = { aspect: 1.6, cameraHeight: 0.4, size: 0.9 }
const hide = (points: Point[], keep: (i: number) => boolean) => points.map((p, i) => (keep(i) ? p : { ...p, visibility: 0.1 }))

describe('squats', () => {
  describe.each([0, 45, 90])('seen from %i degrees', (yaw) => {
    test.each([8, 15, 30])('counts five at %i frames a second', (fps) => {
      for (let seed = 1; seed <= 5; seed++) expect(run('squat', squats(), { yaw, fps, seconds: 14.5, seed }).reps).toBe(5)
    })
    test.each([0.3, 0.95])('counts a person filling %f of the picture', (size) => {
      expect(run('squat', squats(), { yaw, size, seconds: 14.5 }).reps).toBe(5)
    })
    test('counts with a phone near the floor', () => {
      expect(run('squat', squats(), { yaw, cameraHeight: 0.2, size: 0.55, seconds: 14.5 }).reps).toBe(5)
    })
    test('counts quick and slow ones', () => {
      expect(run('squat', squats(5, 1.2), { yaw, fps: 10, seconds: 8 }).reps).toBe(5)
      expect(run('squat', squats(3, 7), { yaw, seconds: 23 }).reps).toBe(3)
    })
    test('half squats ask to go lower and do not count', () => {
      const { reps, hints } = run('squat', squats(5, 2.5, 52), { yaw, seconds: 14.5 })
      expect(reps).toBe(0)
      expect(hints).toContain('go_lower')
    })
    test('standing still does not count, even with strong jitter', () => {
      const { reps, last } = run('squat', () => standing(), { yaw, noise: 0.012, seconds: 60 })
      expect(reps).toBe(0)
      expect(last.phase).toBe('up')
    })
    test('walking about does not count', () => {
      expect(run('squat', (t) => walking(t), { yaw, seconds: 40, shift: (t) => 0.5 * Math.sin(t / 2) }).reps).toBe(0)
    })
    test('waving arms does not count', () => {
      expect(run('squat', (t) => standing(170 - 140 * wave(t, 1.5)), { yaw, seconds: 20 }).reps).toBe(0)
    })
    test('sitting down and staying does not count, nor does getting up later', () => {
      const sit: Pose = (t) => seated(t < 1 ? 0 : t < 2.5 ? (t - 1) / 1.5 : t < 30 ? 1 : Math.max(0, 1 - (t - 30) / 1.5))
      const { states, reps } = run('squat', sit, { yaw, seconds: 34 })
      expect(states[24 * 20].reps).toBe(0)
      expect(reps).toBe(0)
    })
  })

  test('counts long and short thighs', () => {
    for (const length of [0.38, 0.48]) {
      for (const yaw of [0, 90]) expect(run('squat', reps(5, 2.5, (d) => squatAt(d, 82, length)), { yaw, seconds: 14.5 }).reps).toBe(5)
    }
  })
  test('lifting one knee high does not count when both legs are seen', () => {
    expect(run('squat', (t) => walking(t, 80), { yaw: 30, seconds: 20 }).reps).toBe(0)
  })
  test.each([70, 90, 110])('lifting one knee does not count with the far leg hidden, from %i degrees', (yaw) => {
    for (const lift of [60, 80, 100]) {
      for (let seed = 1; seed <= 5; seed++) expect(run('squat', (t) => walking(t, lift), { yaw, seconds: 20, seed }).reps).toBe(0)
    }
  })
  test.each([0, 45, 90])('counts squats that are only just low enough, from %i degrees', (yaw) => {
    for (const fps of [8, 24]) {
      for (let seed = 1; seed <= 5; seed++) expect(run('squat', squats(5, 2.5, 78), { yaw, fps, seconds: 14.5, seed }).reps).toBe(5)
    }
  })
  test.each([-15, 15])('counts with the phone rolled %i degrees', (roll) => {
    for (const yaw of [0, 45, 90]) {
      // Half turned, a roll makes the thigh look longer, so one that is only just low enough can be missed.
      for (const thigh of yaw === 45 ? [82] : [78, 82]) expect(run('squat', squats(5, 2.5, thigh), { yaw, roll, seconds: 14.5 }).reps).toBe(5)
    }
  })
  test('gives the same answer for a tall and a wide picture', () => {
    for (const aspect of [0.5625, 1.7778]) expect(run('squat', squats(), { aspect, seconds: 14.5 }).reps).toBe(5)
  })
  test('starting at the bottom does not count the first way up', () => {
    expect(run('squat', (t) => squatAt(Math.max(0, 1 - t / 2)), { seconds: 4 }).reps).toBe(0)
  })
  test('counts only when back up', () => {
    const { states } = run('squat', squats(1, 4), { seconds: 6 })
    const bottom = states[24 * 3]
    expect(bottom).toMatchObject({ reps: 0, phase: 'down', depth: 1 })
    expect(states.at(-1)).toMatchObject({ reps: 1, phase: 'up', depth: 0 })
  })
})

describe('push-ups', () => {
  describe.each([60, 90, 120])('seen from %i degrees', (yaw) => {
    test.each([8, 15, 30])('counts five at %i frames a second', (fps) => {
      for (let seed = 1; seed <= 5; seed++) expect(run('push_up', pushUps(), { ...flat, yaw, fps, seconds: 12, seed }).reps).toBe(5)
    })
    test('counts small, large, quick and wide-elbow ones', () => {
      expect(run('push_up', pushUps(), { ...flat, yaw, size: 0.4, seconds: 12 }).reps).toBe(5)
      expect(run('push_up', pushUps(), { ...flat, yaw, size: 1.2, seconds: 12 }).reps).toBe(5)
      expect(run('push_up', pushUps(5, 1.2), { ...flat, yaw, fps: 10, seconds: 8 }).reps).toBe(5)
      expect(run('push_up', pushUps(5, 2, 75, 65), { ...flat, yaw, seconds: 12 }).reps).toBe(5)
    })
    test('half push-ups ask to go lower and do not count', () => {
      const { reps, hints } = run('push_up', pushUps(5, 2, 115), { ...flat, yaw, seconds: 12 })
      expect(reps).toBe(0)
      expect(hints).toContain('go_lower')
    })
    test('holding a plank does not count', () => {
      expect(run('push_up', () => pushUpAt(0), { ...flat, yaw, noise: 0.012, seconds: 40 }).reps).toBe(0)
    })
  })

  test.each([0, 45, 90])('bending the arms while standing does not count, from %i degrees', (yaw) => {
    const { reps, last } = run('push_up', (t) => standing(170 - 140 * wave(t, 2)), { yaw, seconds: 20 })
    expect(reps).toBe(0)
    expect(last.phase).toBe('unknown')
  })
  test('pushing up only the chest, with the hips on the floor, does not count', () => {
    for (const yaw of [60, 90, 120]) {
      for (const size of [0.5, 0.9]) {
        for (let seed = 1; seed <= 5; seed++) expect(run('push_up', reps(5, 2, chestUpAt), { ...flat, yaw, size, seconds: 12, seed }).reps).toBe(0)
      }
    }
  })
  test('nor after an honest one', () => {
    const { reps: counted } = run('push_up', (t) => (t < 4 ? pushUps(1)(t) : reps(5, 2, chestUpAt)(t - 4)), { ...flat, seconds: 16 })
    expect(counted).toBe(1)
  })
  test('push-ups on the knees count', () => {
    for (const yaw of [60, 90, 120]) {
      for (let seed = 1; seed <= 5; seed++) expect(run('push_up', reps(5, 2, kneePushUpAt), { ...flat, yaw, seconds: 12, seed }).reps).toBe(5)
    }
  })
  test('squats are not push-ups', () => {
    expect(run('push_up', squats(), { seconds: 14.5 }).reps).toBe(0)
  })
  test('seen head-on, asks to turn sideways', () => {
    const { reps, last } = run('push_up', pushUps(), { ...flat, yaw: 0, seconds: 12 })
    expect(reps).toBe(0)
    expect(last.hint).toBe('turn_side')
  })
})

describe('lost bodies and bad input', () => {
  const start = { reps: 0, phase: 'unknown', depth: 0 }

  test('nobody there, or only a head, asks for the whole body', () => {
    expect(createCounter('squat').push(null, 0, 0.75)).toEqual({ ...start, hint: 'whole_body' })
    for (const exercise of ['squat', 'push_up'] as const) {
      const { last } = run(exercise, squats(), { seconds: 14.5, edit: (p) => hide(p, (i) => i < 11) })
      expect(last).toEqual({ ...start, hint: 'whole_body' })
    }
  })
  test('too close to see the legs asks to step back', () => {
    const { last } = run('squat', () => standing(), { yaw: 0, size: 1.3, cameraHeight: 1.2, seconds: 3, edit: (p) => hide(p, (i) => i < 25) })
    expect(last.hint).toBe('step_back')
  })
  test('single lost frames do not break counting', () => {
    expect(run('squat', squats(), { seconds: 14.5, edit: (p, _t, frame) => (frame % 4 ? p : null) }).reps).toBe(5)
  })
  test('a rep whose bottom was not seen does not count', () => {
    // The middle of the first squat is hidden for 1.7 of its 2.5 seconds.
    const { reps } = run('squat', squats(1), { seconds: 5, edit: (p, t) => (t > 1.4 && t < 3.1 ? null : p) })
    expect(reps).toBe(0)
  })
  test('losing the body at the bottom for long forgets that rep and keeps the others', () => {
    const { reps, states } = run('squat', squats(2, 5), { seconds: 12, edit: (p, t) => (t > 8.3 && t < 9.7 ? null : p) })
    expect(states[Math.round(24 * 9.6)]).toMatchObject({ reps: 1, phase: 'unknown', hint: 'whole_body' })
    expect(reps).toBe(1)
  })
  test('a long pause between frames forgets the half-done rep', () => {
    const { counter } = run('squat', () => squatAt(0), { seconds: 1 })
    expect(run('squat', () => squatAt(1), { seconds: 1 }, counter, 2100).last.phase).toBe('down')
    expect(run('squat', () => squatAt(0), { seconds: 1 }, counter, 6000).last.reps).toBe(0)
  })
  test('one wrong frame is not a rep', () => {
    const next = random(9)
    const { reps } = run('squat', () => standing(), { fps: 8, seconds: 20, edit: (p, t, frame) => (frame % 8 ? p : see(squatAt(1), {}, t, next)) })
    expect(reps).toBe(0)
  })
  test('time standing still or going backwards changes nothing', () => {
    const { counter, last } = run('squat', () => standing(), { seconds: 1 })
    const low = see(squatAt(1), {}, 0, random(1))
    for (let i = 0; i < 30; i++) expect(counter.push(low, 1900 - i * 10, 0.75)).toEqual(last)
    expect(counter.push(low, NaN, 0.75)).toEqual(last)
  })
  test('a clock that starts again keeps the reps and goes on counting', () => {
    const { counter } = run('squat', squats(2), { seconds: 7 }, undefined, 90_000)
    expect(run('squat', squats(2), { seconds: 7 }, counter, 0).reps).toBe(4)
  })
  test('broken numbers are treated as nobody there', () => {
    const counter = createCounter('squat')
    const good = see(standing(), {}, 0, random(1))
    expect(counter.push(good.map((p) => ({ ...p, x: NaN })), 1, 0.75).hint).toBe('whole_body')
    expect(counter.push(good.slice(0, 5), 2, 0.75).hint).toBe('whole_body')
    expect(counter.push(good, 3, 0).hint).toBe('whole_body')
  })
  test('answers are separate objects', () => {
    const counter = createCounter('squat')
    expect(counter.push(null, 1, 1)).not.toBe(counter.push(null, 2, 1))
  })
})
