import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { rollOf, watchLevel } from './level'

const G = 9.81
/** Gravity as a phone reports it: rolled sideways, and leaning back from upright. */
function gravity(roll: number, back = 15) {
  const [r, b] = [(roll * Math.PI) / 180, (back * Math.PI) / 180]
  return { x: G * Math.cos(b) * Math.sin(r), y: G * Math.cos(b) * Math.cos(r), z: G * Math.sin(b) }
}

describe('rollOf', () => {
  test.each([0, 10, 25, 45, 80, -10, -25])('reads a roll of %i degrees', (roll) => {
    for (const back of [0, 15, 40, -20]) expect(rollOf(gravity(roll, back), 0)).toBeCloseTo(Math.abs(roll), 5)
  })
  test('is measured from what the screen shows', () => {
    expect(rollOf({ x: G, y: 0, z: 0 }, 90)).toBeCloseTo(0, 5)
    expect(rollOf({ x: -G, y: 0, z: 0 }, 270)).toBeCloseTo(0, 5)
    expect(rollOf({ x: 0, y: -G, z: 0 }, 180)).toBeCloseTo(0, 5)
    expect(rollOf({ x: G, y: 0, z: 0 }, 0)).toBeCloseTo(90, 5)
    for (const angle of [90, 270]) expect(rollOf(gravity(65), angle)).toBeCloseTo(25, 5)
  })
  test('is the same on an iPhone, which turns all signs around', () => {
    const { x, y, z } = gravity(25)
    expect(rollOf({ x: -x, y: -y, z: -z }, 0)).toBeCloseTo(25, 5)
  })
  test('cannot tell when nearly flat, shaken, falling or without numbers', () => {
    expect(rollOf(gravity(40, 80), 0)).toBeNull()
    expect(rollOf(gravity(40, -80), 0)).toBeNull()
    expect(rollOf({ x: 20, y: 5, z: 0 }, 0)).toBeNull()
    expect(rollOf({ x: 0, y: 0, z: 0 }, 0)).toBeNull()
    expect(rollOf({ x: null, y: null, z: null }, 0)).toBeNull()
    expect(rollOf({ x: NaN, y: G, z: 0 }, 0)).toBeNull()
    expect(rollOf(null, 0)).toBeNull()
    expect(rollOf(gravity(40), undefined)).toBeNull()
  })
})

describe('watchLevel', () => {
  let level: ReturnType<typeof watchLevel>
  const send = (value: unknown) => window.dispatchEvent(Object.assign(new Event('devicemotion'), { accelerationIncludingGravity: value }))
  function hold(roll: number, ms: number) {
    for (let t = 0; t < ms; t += 50) {
      vi.advanceTimersByTime(50)
      send(gravity(roll))
    }
  }
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('screen', { orientation: { angle: 0 } })
    level = watchLevel()
  })
  afterEach(() => {
    level.stop()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  test('says so after half a second, and stops saying it when level again', () => {
    hold(25, 400)
    expect(level.tilted()).toBe(false)
    hold(25, 300)
    expect(level.tilted()).toBe(true)
    hold(5, 50)
    expect(level.tilted()).toBe(false)
    hold(-30, 700)
    expect(level.tilted()).toBe(true)
  })
  test('a small roll or a short knock is fine', () => {
    hold(15, 2000)
    expect(level.tilted()).toBe(false)
    for (let i = 0; i < 5; i++) {
      hold(40, 300)
      hold(0, 100)
      expect(level.tilted()).toBe(false)
    }
  })
  test('follows the screen when it turns', () => {
    hold(90, 700)
    expect(level.tilted()).toBe(true)
    vi.stubGlobal('screen', { orientation: { angle: 90 } })
    hold(90, 700)
    expect(level.tilted()).toBe(false)
  })
  test('no event, an empty one, or a sensor that went quiet is not tilted', () => {
    vi.advanceTimersByTime(5000)
    expect(level.tilted()).toBe(false)
    send(null)
    send({ x: null, y: null, z: null })
    expect(level.tilted()).toBe(false)
    hold(30, 700)
    vi.advanceTimersByTime(3000)
    expect(level.tilted()).toBe(false)
    hold(30, 100)
    expect(level.tilted()).toBe(false)
  })
  test('stop ends it', () => {
    hold(30, 700)
    level.stop()
    expect(level.tilted()).toBe(false)
    hold(30, 700)
    expect(level.tilted()).toBe(false)
  })
})
