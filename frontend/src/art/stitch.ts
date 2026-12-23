import { cached, line, random, rotate, round, type Point } from './paths'

/** Threads laid side by side across a shape, ready for <Satin>. Only the dark and light strands are lines: the middle one is the shape itself. */
export interface Laid {
  shape: string
  dark: string
  light: string
}

/** degrees is the direction of the thread, gap the distance between threads and longest the length of one stitch. */
export function lay(points: readonly Point[], degrees: number, gap = 1.6, longest = 13, seed = 7): Laid {
  const rr = random(seed + points.length)
  const p = points.map((q) => rotate(q, -degrees))
  const ys = p.map((q) => q[1])
  const end = Math.max(...ys)
  const out = { dark: '', light: '' }
  let row = 0
  for (let y = Math.min(...ys) + gap * 0.5; y < end; y += gap, row++) {
    const xs: number[] = []
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      if (p[i][1] > y !== p[j][1] > y) xs.push(((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0])
    }
    xs.sort((a, b) => a - b)
    for (let i = 0; i + 1 < xs.length; i += 2) {
      let a = xs[i] - rr(0, 0.5)
      const b = xs[i + 1] + rr(0, 0.5)
      while (a < b - 0.3) {
        const to = b - a > longest * 1.35 ? a + longest * (row % 2 ? 0.62 : 1) * rr(0.85, 1.1) : b
        const pick = rr(0, 1)
        if (pick < 0.72) {
          const from = rotate([a + 0.35, y], degrees)
          const till = rotate([to - 0.35, y + rr(-0.2, 0.2)], degrees)
          out[pick < 0.36 ? 'dark' : 'light'] += `M${round(from[0])} ${round(from[1])}l${round(till[0] - from[0])} ${round(till[1] - from[1])}`
        }
        a = to
      }
    }
  }
  return { shape: line(points), ...out }
}

export interface Crosses {
  /** First leg of every cross. */
  under: string
  /** Second leg, on top. */
  over: string
  /** The same places as printed dots, before they are sewn. */
  dots: string
}

/** Counted cross stitch. rows is a chart: every letter that is not a dot is one colour. keep leaves some squares bare. */
export const chart = cached((rows: readonly string[], cell: number, x: number, y: number, keep: 'all' | 'left' | 'few' = 'all') => {
  const rr = random(rows.length * 31 + rows[0].length)
  const out: Record<string, Crosses> = {}
  const half = cell * 0.4
  const dot = 'h.01'
  rows.forEach((row, j) =>
    [...row].forEach((letter, i) => {
      if (letter === '.') return
      const one = (out[letter] ??= { under: '', over: '', dots: '' })
      const [cx, cy] = [x + (i + 0.5) * cell, y + (j + 0.5) * cell]
      const sewn = keep === 'all' || (keep === 'left' ? i < row.length / 2 : (i * 7 + j * 5) % 4 === 0)
      if (!sewn) {
        one.dots += `M${round(cx)} ${round(cy)}${dot}`
        return
      }
      const w = rr(-0.12, 0.12)
      one.under += `M${round(cx - half + w)} ${round(cy + half)}l${round(half * 2)} ${round(-half * 2 + w)}`
      one.over += `M${round(cx - half)} ${round(cy - half + w)}l${round(half * 2 + w)} ${round(half * 2)}`
    }),
  )
  return out
})

/** Chart of the same squares, only as printed dots. */
export const dotted = cached((rows: readonly string[], cell: number, x: number, y: number) =>
  rows.flatMap((row, j) => [...row].map((letter, i) => (letter === '.' ? '' : `M${round(x + (i + 0.5) * cell)} ${round(y + (j + 0.5) * cell)}h.01`))).join(''),
)

/** Short ticks that hold a patch to the cloth, pointing inwards. */
export function blanketTicks(edge: readonly Point[], length: number, every = 6.5) {
  let d = ''
  let far = every / 2
  edge.forEach((a, i) => {
    const b = edge[(i + 1) % edge.length]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    for (; far < l; far += every) {
      const x = a[0] + ((b[0] - a[0]) * far) / l
      const y = a[1] + ((b[1] - a[1]) * far) / l
      d += `M${round(x)} ${round(y)}l${round((-(b[1] - a[1]) / l) * length)} ${round(((b[0] - a[0]) / l) * length)}`
    }
    far -= l
  })
  return d
}

/** Loose thread with a kink, left after stitches were taken out. */
export const LOOSE = 'c3 -4 8 -3 9 1s6 5 9 0'
