/** Drawing maths. Every function is pure: the same arguments always give the same path. */
export type Point = readonly [number, number]

export const round = (n: number) => +n.toFixed(1)
export const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))
export const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
/** Direction from a to b in degrees. */
export const angle = (a: Point, b: Point) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI

export function rotate([x, y]: Point, degrees: number, [cx, cy]: Point = [0, 0]): Point {
  const a = (degrees * Math.PI) / 180
  return [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]
}

/** Turns, scales and then moves points. */
export const place = (points: readonly Point[], x: number, y: number, scale = 1, degrees = 0, flip = false): Point[] =>
  points.map((p) => {
    const q = degrees ? rotate(p, degrees) : p
    return [x + (flip ? -q[0] : q[0]) * scale, y + q[1] * scale]
  })

/** Repeatable "random" numbers between a and b. */
export function random(seed: number) {
  let state = seed * 7919 + 13
  return (a: number, b: number) => {
    state = (state * 16807) % 2147483647
    return a + ((b - a) * state) / 2147483647
  }
}

/** Remembers results. The store is emptied when full, so resizing cannot grow it forever. */
export function cached<A extends unknown[], T>(make: (...args: A) => T, limit = 300) {
  const store = new Map<string, T>()
  return (...args: A): T => {
    const key = JSON.stringify(args)
    const hit = store.get(key)
    if (hit !== undefined) return hit
    const value = make(...args)
    if (store.size >= limit) store.clear()
    store.set(key, value)
    return value
  }
}

/** Soft line through control points, as many small steps. */
export function curve(points: readonly Point[], close = true, steps = 5): Point[] {
  const n = points.length
  const at = (i: number) => (close ? points[(i + n) % n] : points[clamp(i, 0, n - 1)])
  const out: Point[] = []
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      const f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + e[j]) * t ** 3)
      out.push([f(0), f(1)])
    }
  }
  if (!close) out.push(points[n - 1])
  return out
}

export const line = (points: readonly Point[], close = true) => `M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}${close ? 'Z' : ''}`

export const ellipse = (cx: number, cy: number, rx: number, ry = rx, n = 28): Point[] =>
  Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((i / n) * 2 * Math.PI), cy + ry * Math.sin((i / n) * 2 * Math.PI)])

/** Slightly uneven edge, as a hand would leave it. */
export function uneven(points: readonly Point[], amount: number, seed: number): Point[] {
  const rr = random(seed)
  const n = Math.max(3, Math.round(points.length / 6))
  const shift = Array.from({ length: n }, () => [rr(-amount, amount), rr(-amount, amount)] as const)
  return points.map((p, i) => {
    const x = (i / points.length) * n
    const k = Math.floor(x)
    const m = mix(shift[k % n], shift[(k + 1) % n], (1 - Math.cos((x - k) * Math.PI)) / 2)
    return [p[0] + m[0], p[1] + m[1]]
  })
}

/** A cut patch of cloth: rounded box with a hand-made edge, in even steps. */
export function patchShape(x: number, y: number, w: number, h: number, r: number, amount: number, seed: number) {
  const p: Point[] = []
  const side = (a: Point, b: Point) => {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7))
    for (let i = 0; i < n; i++) p.push(mix(a, b, i / n))
  }
  const corner = (cx: number, cy: number, from: number) => {
    for (let i = 0; i < 5; i++) p.push(rotate([cx + r, cy], from + i * 18, [cx, cy]))
  }
  side([x + r, y], [x + w - r, y])
  corner(x + w - r, y + r, -90)
  side([x + w, y + r], [x + w, y + h - r])
  corner(x + w - r, y + h - r, 0)
  side([x + w - r, y + h], [x + r, y + h])
  corner(x + r, y + h - r, 90)
  side([x, y + h - r], [x, y + r])
  corner(x + r, y + r, 180)
  return uneven(p, amount, seed)
}

/** Outline around a bone. Rows: place along the bone, width in front, width behind. */
export function bone(a: Point, b: Point, form: readonly (readonly [number, number, number])[], k = 1) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  const at = (t: number, w: number): Point => [a[0] + u[0] * t * l + u[1] * w * k, a[1] + u[1] * t * l - u[0] * w * k]
  return curve([...form.map(([t, front]) => at(t, front)), ...[...form].reverse().map(([t, , back]) => at(t, -back))], true, 3)
}

/** Where the knee or elbow goes for a limb from a to b. */
export function joint(a: Point, b: Point, l1: number, l2: number, side: number): Point {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const m = clamp(Math.hypot(dx, dy), 0.01, l1 + l2 - 0.05)
  const turn = Math.atan2(dy, dx)
  const k = Math.acos(clamp((l1 * l1 + m * m - l2 * l2) / (2 * l1 * m), -1, 1))
  return [a[0] + l1 * Math.cos(turn + side * k), a[1] + l1 * Math.sin(turn + side * k)]
}

/** The end of the sewn part: thread ends of different lengths at x = 0, with everything to the left kept. */
export const threadEdge = cached((height: number, seed: number, size: number = 1) => {
  const rr = random(seed)
  let d = 'M-4000 -1H0'
  for (let y = -1; y < height; ) {
    y = Math.min(height + 1, y + rr(1.8, 3.2) * size)
    d += `H${round(rr(-5, 5) * size)}V${round(y)}`
  }
  return `${d}H-4000Z`
})
