/** Drawing maths. Every function is pure: the same arguments always give the same path. */
export type Point = readonly [number, number]

export const round = (n: number) => +n.toFixed(1)
export const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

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

export function smooth(points: readonly Point[], close = true, tension = 0.17) {
  const n = points.length
  const at = (i: number) => (close ? points[(i + n) % n] : points[clamp(i, 0, n - 1)])
  let d = `M${round(points[0][0])},${round(points[0][1])}`
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    d += `C${round(b[0] + (c[0] - a[0]) * tension)},${round(b[1] + (c[1] - a[1]) * tension)} ${round(c[0] - (e[0] - b[0]) * tension)},${round(c[1] - (e[1] - b[1]) * tension)} ${round(c[0])},${round(c[1])}`
  }
  return d + (close ? 'Z' : '')
}

/** A hand-painted rounded box. */
export const dab = cached((x: number, y: number, w: number, h: number, wobble: number, seed: number, step: number = 18) => {
  const rr = random(seed)
  const p: Point[] = []
  const nx = Math.max(3, Math.round(w / step))
  const ny = Math.max(1, Math.round(h / step))
  const c = Math.min(h * 0.28, 10)
  for (let i = 0; i <= nx; i++) p.push([x + c + ((w - 2 * c) * i) / nx, y + rr(0, wobble)])
  for (let i = 0; i <= ny; i++) p.push([x + w - rr(0, wobble), y + c + ((h - 2 * c) * i) / ny])
  for (let i = nx; i >= 0; i--) p.push([x + c + ((w - 2 * c) * i) / nx, y + h - rr(0, wobble)])
  for (let i = ny; i >= 0; i--) p.push([x + rr(0, wobble), y + c + ((h - 2 * c) * i) / ny])
  return smooth(p)
})

/** Long flat brush streaks in one path. */
export const streaks = cached(
  (x: number, y: number, w: number, h: number, count: number, seed: number, min: number = 40, max: number = 160) => {
    const rr = random(seed)
    let d = ''
    for (let i = 0; i < count; i++) {
      const a = x + rr(-20, w)
      const b = y + rr(2, h - 2)
      const length = rr(min, max)
      const bend = rr(-2, 2)
      const x2 = Math.min(x + w, a + length)
      const x1 = Math.max(x, a)
      if (x2 - x1 < 8) continue
      d += `M${round(x1)},${round(b)}q${round((x2 - x1) / 2)},${round(bend)} ${round(x2 - x1)},${round(bend / 2)}`
    }
    return d
  },
)

export const specks = cached(
  (x: number, y: number, w: number, h: number, count: number, seed: number, min: number = 0.4, max: number = 1.3) => {
    const rr = random(seed)
    let d = ''
    for (let i = 0; i < count; i++) {
      const r = rr(min, max)
      const X = x + rr(r, w - r)
      const Y = y + rr(r, h - r)
      d += `M${round(X)},${round(Y)}l${round(r * 1.6)},${round(-r)} ${round(r)},${round(r * 1.5)} ${round(-r * 1.5)},${round(r)}Z`
    }
    return d
  },
)

/** One running-spiral wave. */
export function curl(x: number, y: number, w: number, h: number) {
  const q = (a: number, b: number) => `${round(x + a * w)},${round(y + b * h)}`
  return `M${q(0, 1)}C${q(0.22, 1)} ${q(0.28, 0)} ${q(0.62, 0)}C${q(0.92, 0)} ${q(0.98, 0.62)} ${q(0.72, 0.66)}C${q(0.6, 0.66)} ${q(0.57, 0.42)} ${q(0.7, 0.38)}C${q(0.52, 0.3)} ${q(0.42, 0.8)} ${q(0.66, 0.94)}C${q(0.78, 1)} ${q(0.9, 1)} ${q(1, 1)}Z`
}

/** A limb: two circles joined by straight sides. */
export function capsule(a: Point, r1: number, b: Point, r2: number) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const length = Math.hypot(dx, dy) || 0.01
  const angle = Math.atan2(dy, dx)
  const k = Math.acos(clamp((r1 - r2) / length, -1, 1))
  const pt = (c: Point, r: number, t: number) => `${round(c[0] + r * Math.cos(t))},${round(c[1] + r * Math.sin(t))}`
  return `M${pt(a, r1, angle + k)}A${r1},${r1} 0 1 1 ${pt(a, r1, angle - k)}L${pt(b, r2, angle - k)}A${r2},${r2} 0 0 1 ${pt(b, r2, angle + k)}Z`
}

/** Where the knee or elbow goes for a limb from a to b. */
export function joint(a: Point, b: Point, l1: number, l2: number, side: number): Point {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const m = clamp(Math.hypot(dx, dy), 0.01, l1 + l2 - 0.05)
  const angle = Math.atan2(dy, dx)
  const k = Math.acos(clamp((l1 * l1 + m * m - l2 * l2) / (2 * l1 * m), -1, 1))
  return [a[0] + l1 * Math.cos(angle + side * k), a[1] + l1 * Math.sin(angle + side * k)]
}

/** Ragged brush end at x = 0, with paint everywhere to its left. */
export const brushEdge = cached((height: number, seed: number, size: number = 1) => {
  const rr = random(seed)
  let d = 'M-4000,-1H0'
  let y = -1
  while (y < height) {
    const h = rr(5, 11) * size
    const e = rr(-15, 17) * size
    const y2 = Math.min(height + 1, y + h)
    d += `C${round(e + 5 * size)},${round(y + 0.5)} ${round(e + 5 * size)},${round(y2 - 0.5)} ${round(rr(-9, 3) * size)},${round(y2)}`
    y = y2
  }
  return `${d}H-4000Z`
})

/** Uneven strip of worn plaster, used over a missed day. */
export const wornStrip = cached((x: number, w: number, height: number, seed: number, flakes: number) => {
  const rr = random(seed)
  const side = (edge: (n: number) => number) => {
    const rows: [number, number, number][] = []
    for (let y = 0; y < height; ) {
      const h = rr(6, 13)
      rows.push([edge(rr(0, 9)), y, Math.min(height, y + h)])
      y += h
    }
    return rows
  }
  const right = side((n) => x + w - n)
  const left = side((n) => x + n)
  let strip = `M${round(x + 6)},0H${round(x + w - 6)}`
  for (const [a, p, q] of right) strip += `L${round(a)},${round(p + 1)}L${round(a - 2)},${round(q)}`
  strip += `L${round(x + 6)},${height}`
  for (const [a, p, q] of left.reverse()) strip += `L${round(a)},${round(q - 1)}L${round(a + 2)},${round(p)}`
  let chips = ''
  for (let k = 0; k < flakes; k++) {
    const b = rr(4, height - 14)
    const z = rr(4, 10)
    const a = k % 2 ? x + w - rr(3, 13) : x + rr(-3, 7)
    chips += dab(a, b, z * 1.2, z, 2.4, seed + k * 7 + 169, 5)
  }
  return { strip: `${strip}Z`, chips }
})
