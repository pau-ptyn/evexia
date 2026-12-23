/** Says when the phone is rolled sideways, so that a level body looks sloped in the picture. */

type Gravity = { x: number | null; y: number | null; z: number | null }

const MAX_ROLL = 20 // degrees
const LONG_MS = 500
/** A sensor that sends nothing for this long is not trusted. */
const QUIET_MS = 1000
/** Metres per second squared. Outside of this the phone is being moved, and not only gravity is measured. */
const STILL = [7, 13]
/** Share of gravity along the screen. Lower is lying nearly flat, within about 20 degrees. */
const FLAT = 0.35

/**
 * Degrees between "up" on the screen and real up, from 0 to 90, or null when it cannot tell. `screenAngle` is
 * screen.orientation.angle. iPhones report gravity with the opposite signs, so a phone that is exactly upside down
 * reads as 0.
 */
export function rollOf(gravity: Gravity | null | undefined, screenAngle: number | undefined): number | null {
  if (!gravity || screenAngle === undefined) return null
  const { x, y, z } = gravity
  if (x === null || y === null || z === null) return null
  const total = Math.hypot(x, y, z)
  // Written so that NaN also ends here.
  if (!(total >= STILL[0] && total <= STILL[1]) || Math.hypot(x, y) < FLAT * total) return null
  const turn = (screenAngle * Math.PI) / 180
  const across = x * Math.cos(turn) - y * Math.sin(turn)
  const up = x * Math.sin(turn) + y * Math.cos(turn)
  return (Math.atan2(Math.abs(across), Math.abs(up)) * 180) / Math.PI
}

/** Call stop() when done. Without a sensor, or without the permission that iPhones ask for, tilted() stays false. */
export function watchLevel(): { tilted(): boolean; stop(): void } {
  let since: number | null = null // start of the roll
  let last = -Infinity // time of the last event

  const onMotion = (event: DeviceMotionEvent) => {
    const now = performance.now()
    if (now - last > QUIET_MS) since = null
    last = now
    // Old browsers have no screen.orientation: then it cannot tell.
    const roll = rollOf(event.accelerationIncludingGravity, (screen.orientation as ScreenOrientation | undefined)?.angle)
    since = roll !== null && roll > MAX_ROLL ? (since ?? now) : null
  }
  window.addEventListener('devicemotion', onMotion)
  return {
    tilted() {
      const now = performance.now()
      return since !== null && now - last <= QUIET_MS && now - since > LONG_MS
    },
    stop() {
      window.removeEventListener('devicemotion', onMotion)
      since = null
    },
  }
}
