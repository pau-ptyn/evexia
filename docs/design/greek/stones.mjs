// Lays small stones the way a mosaic maker does: rows follow the outline of each shape, then the ground is filled.
import { inside, rng, r1 } from './lib.mjs'
const dd = (p) => 'M' + p.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L') + 'Z'
export class Floor {
  constructor(x, y, w, h, seed = 1) { Object.assign(this, { x, y, w, h, seed, id: new Int16Array(w * h).fill(-1), parts: [], under: [] }) }
  /** opts: size, colour(info), keep(x, y) -> 0..1 chance that the stone is there, follow = rows that follow the outline */
  add(poly, opts) {
    const k = this.parts.push(opts) - 1
    // tinted mortar under small pictures keeps their outline clear
    if (opts.under && opts.clip !== 'none') this.under.push(`<path d="${dd(poly)}" fill="${opts.under}" ${opts.edge ? `stroke="${opts.edge}" stroke-width="${opts.edgeW ?? 2.4}" stroke-linejoin="round"` : ''} ${opts.clip && opts.clip !== 'none' ? `clip-path="url(#${opts.clip})"` : ''}/>`)
    const p = poly.map(([a, b]) => [a - this.x, b - this.y])
    const ys = p.map((q) => q[1])
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(this.h - 1, Math.ceil(Math.max(...ys))); y++) {
      const xs = []
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y + 0.5 !== p[j][1] > y + 0.5) xs.push(((p[j][0] - p[i][0]) * (y + 0.5 - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0])
      // non-zero enough for our simple shapes: fill between sorted pairs
      xs.sort((a, b) => a - b)
      for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.max(0, Math.round(xs[i])); x < Math.min(this.w, Math.round(xs[i + 1])); x++) this.id[y * this.w + x] = k
    }
    return this
  }
  /** Same shape with a border of its own stones around it. */
  line(poly, r, opts) {
    const k = this.parts.push(opts) - 1
    for (let i = 0; i < poly.length; i++) {
      const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length]
      const n = Math.ceil(Math.hypot(bx - ax, by - ay)) || 1
      for (let j = 0; j < n; j++) { const cx = ax + ((bx - ax) * j) / n - this.x, cy = ay + ((by - ay) * j) / n - this.y; for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (x >= 0 && y >= 0 && x < this.w && y < this.h && (x - cx) ** 2 + (y - cy) ** 2 <= r * r) this.id[y * this.w + x] = k }
    }
    return this
  }
  lay() {
    const { w, h, id } = this
    const D = new Float32Array(w * h).fill(1e4)
    const I = (x, y) => y * w + x
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = id[I(x, y)]; if ((x + 1 < w && id[I(x + 1, y)] !== c) || (y + 1 < h && id[I(x, y + 1)] !== c) || (x && id[I(x - 1, y)] !== c) || (y && id[I(x, y - 1)] !== c)) D[I(x, y)] = 0.5 }
    const pass = (xs, ys, o) => { for (const y of ys) for (const x of xs) { let m = D[I(x, y)]; for (const [a, b, c] of o) { const p = x + a, q = y + b; if (p >= 0 && q >= 0 && p < w && q < h) m = Math.min(m, D[I(p, q)] + c) } D[I(x, y)] = m } }
    const X = [...Array(w).keys()], Y = [...Array(h).keys()]
    pass(X, Y, [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.414], [1, -1, 1.414]])
    pass([...X].reverse(), [...Y].reverse(), [[1, 0, 1], [0, 1, 1], [1, 1, 1.414], [-1, 1, 1.414]])
    const dist = (x, y) => { x = Math.max(0, Math.min(w - 1.01, x - 0.5)); y = Math.max(0, Math.min(h - 1.01, y - 0.5)); const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, a2 = Math.min(w - 1, a + 1), b2 = Math.min(h - 1, b + 1); return (D[I(a, b)] * (1 - u) + D[I(a2, b)] * u) * (1 - v) + (D[I(a, b2)] * (1 - u) + D[I(a2, b2)] * u) * v }
    const grad = (x, y) => { const gx = dist(x + 1.6, y) - dist(x - 1.6, y), gy = dist(x, y + 1.6) - dist(x, y - 1.6), l = Math.hypot(gx, gy) || 1; return [gx / l, gy / l] }
    const cell = 4, hash = new Map()
    const near = (x, y, r) => { for (let a = Math.floor((x - r) / cell); a <= (x + r) / cell; a++) for (let b = Math.floor((y - r) / cell); b <= (y + r) / cell; b++) for (const s of hash.get(a * 9999 + b) ?? []) if ((s[0] - x) ** 2 + (s[1] - y) ** 2 < ((r + s[2]) / 2) ** 2) return true; return false }
    const rr = rng(this.seed)
    const out = new Map()
    const put = (x, y, s, ang, part, gx, gy) => {
      const key = Math.floor(x / cell) * 9999 + Math.floor(y / cell)
      if (!hash.has(key)) hash.set(key, [])
      hash.get(key).push([x, y, s])
      const X0 = x + this.x, Y0 = y + this.y
      if (part.keep && rr() > part.keep(X0, Y0)) return
      const c = part.colour({ x: X0, y: Y0, gx, gy, d: dist(x, y), rr })
      if (!c) return
      const a = ang + rr(-0.09, 0.09), u = s * 0.46, k = Math.cos(a), l = Math.sin(a), j = s * 0.085
      const q = [[-u, -u], [u, -u], [u, u], [-u, u]].map(([p, o]) => { p += rr(-j, j); o += rr(-j, j); return [r1(X0 + p * k - o * l), r1(Y0 + p * l + o * k)] })
      out.set(c, (out.get(c) ?? '') + `M${q[0]}L${q[1]}L${q[2]}L${q[3]}Z`)
    }
    this.parts.forEach((part, k) => {
      const s = part.size, own = (x, y) => x >= 0 && y >= 0 && x < w && y < h && id[I(Math.floor(x), Math.floor(y))] === k
      for (let row = 0; row < (part.follow ?? 99); row++) {
        const L = (row + 0.5) * s
        let any = false
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (id[I(x, y)] !== k || Math.abs(D[I(x, y)] - L) > 0.75) continue
          any = true
          if (near(x + 0.5, y + 0.5, s * 0.93)) continue
          for (const dir of [1, -1]) {
            let px = x + 0.5, py = y + 0.5
            for (let n = 0; n < 900; n++) {
              const [gx, gy] = grad(px, py)
              if (n || dir === 1) { if (!own(px, py) || Math.abs(dist(px, py) - L) > s * 0.4 || near(px, py, s * 0.93)) break; put(px, py, s, Math.atan2(gy, gx), part, gx, gy) }
              px += -gy * dir * s * 1.02; py += gx * dir * s * 1.02
              const e = L - dist(px, py), [hx, hy] = grad(px, py)
              px += hx * e * 0.8; py += hy * e * 0.8
            }
          }
        }
        if (!any) break
      }
      if (part.follow !== undefined) for (let y = s / 2; y < h; y += s * 1.03) { const o = rr(0, s); for (let x = o; x < w; x += s * (1.03 + rr(0, 0.08))) if (own(x, y) && !near(x, y, s * 0.93)) put(x, y + rr(-0.25, 0.25), s, 0, part, 0, 0) }
      // small cut pieces close the gaps
      for (const f of [0.68, 0.46]) if (s * f > 1.5) for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (id[I(x, y)] === k && D[I(x, y)] > s * f * 0.36 && !near(x + 0.5, y + 0.5, s * f * 1.02)) { const [gx, gy] = grad(x, y); put(x + 0.5, y + 0.5, s * f, Math.atan2(gy, gx), part, gx, gy) }
    })
    return this.under.join('') + [...out].map(([c, p]) => `<path d="${p}" fill="${c}"/>`).join('')
  }
}
/** Pick from a palette; the first colours are more common. */
export const pick = (list, rr) => list[Math.floor(rr() ** 1.35 * list.length)]
export { inside }
