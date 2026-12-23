// Direction 5: island needlework. Everything is thread: laid satin for bodies, counted crosses for borders and days.
import { G, P, S, athlete, at, art, brush, curve, d, dayState, ellipse, mix, move, moves, page, panel, POSE, rng, rot, rough, r1 } from './lib.mjs'
const INK = '#1d2741', LINEN = '#efe5cf'
const T = { red: ['#b3262b', '#a51f26', '#c0343a'], blue: ['#27548a', '#1f4778', '#346399'], green: ['#4f7a44', '#446b3a', '#5f8b52'], gold: ['#d99a25', '#cb8b1b', '#e5ab3d'], skin: ['#cf8c5c', '#c37f50', '#da9b6c'], dark: ['#33222a', '#281a21', '#3f2c35'], cream: ['#f6eedc', '#ece2cb', '#fffaf0'], rose: ['#d8747c', '#cc666f', '#e2868d'], brown: ['#7a4424', '#6d3b1e', '#89502d'], amber: ['#c06f2c', '#b26323', '#ce7f3c'], night: ['#22365f', '#1b2d52', '#2a4170'] }
/** Collect threads by colour and width so a picture stays a small file. */
class Hoop {
  constructor(seed = 1) { this.rr = rng(seed); this.seq = [] }
  add(c, w, p) { const l = this.seq.at(-1); if (l && l.k === this.layer) { l.m.set(c + '|' + w, (l.m.get(c + '|' + w) ?? '') + p) } else this.seq.push({ k: this.layer, m: new Map([[c + '|' + w, p]]) }) ; return this }
  next() { this.layer = (this.layer ?? 0) + 1; return this }
  /** Laid threads across a shape. share(x, y): false leaves the linen bare. */
  satin(poly, col, ang = 0, { gap = 1.75, max = 13, share, under = true } = {}) {
    this.next()
    const q = poly.map((p) => rot(p, -ang)), ys = q.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys)
    if (under && !share) this.add(`fill:${col[1]}`, 0, d(poly))
    this.next()
    let row = 0
    for (let y = y0 + gap * 0.5; y < y1; y += gap, row++) {
      const xs = []
      for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i][1] > y !== q[j][1] > y) xs.push(((q[j][0] - q[i][0]) * (y - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0])
      xs.sort((a, b) => a - b)
      for (let i = 0; i + 1 < xs.length; i += 2) {
        let a = xs[i] - this.rr(0, 0.5); const e = xs[i + 1] + this.rr(0, 0.5)
        while (a < e - 0.2) {
          const n = e - a > max * 1.35 ? a + max * (row % 2 ? 0.62 : 1) * this.rr(0.85, 1.1) : e
          const p = rot([a + 0.35, y + this.rr(-0.15, 0.15)], ang), r = rot([n - 0.35, y + this.rr(-0.15, 0.15)], ang), m = mix(p, r, 0.5)
          if (!share || share(...m)) this.add(col[Math.floor(this.rr() * col.length)], r1(gap * 0.86), `M${r1(p[0])} ${r1(p[1])}L${r1(r[0])} ${r1(r[1])}`)
          a = n
        }
      }
    }
    return this
  }
  /** Stem or running stitch along a line. */
  line(pts, col, w = 1.5, len = 4.6, gapL = 0.5, { close, share } = {}) {
    this.next(); const p = close ? [...pts, pts[0]] : pts; let carry = 0, start = p[0], on = true
    for (let i = 1; i < p.length; i++) { let a = p[i - 1]; const b = p[i]; let L = Math.hypot(b[0] - a[0], b[1] - a[1]); while (carry + L >= (on ? len : gapL)) { const k = ((on ? len : gapL) - carry) / L; const c = mix(a, b, k); if (on && (!share || share(...c))) this.add(col[Math.floor(this.rr() * col.length)], w, `M${r1(start[0])} ${r1(start[1])}L${r1(c[0])} ${r1(c[1])}`); a = c; start = c; L = Math.hypot(b[0] - a[0], b[1] - a[1]); carry = 0; on = !on } carry += L }
    return this
  }
  cross(x, y, s, col) { const u = s * 0.4, j = () => this.rr(-0.14, 0.14); this.add(col[1], r1(s * 0.32), `M${r1(x - u + j())} ${r1(y + u)}L${r1(x + u)} ${r1(y - u + j())}`); return this.add2(col[2], r1(s * 0.32), `M${r1(x - u)} ${r1(y - u + j())}L${r1(x + u + j())} ${r1(y + u)}`) }
  add2(c, w, p) { (this.tops ??= []).push([c, w, p]); return this }
  chart(rows, x, y, s, pal, { share, bare } = {}) { this.next(); this.tops = []; rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '.') return; const X = x + (i + 0.5) * s, Y = y + (j + 0.5) * s; if (!share || share(X, Y, i, j)) this.cross(X, Y, s, pal[ch] ?? pal['#']); else if (bare) this.add('fill:' + bare, 0, `M${r1(X - 0.75)} ${r1(Y)}a.75 .75 0 1 0 1.5 0a.75 .75 0 1 0-1.5 0Z`) })); this.next(); for (const t of this.tops) this.add(...t); return this }
  out() { return this.seq.map(({ m }) => [...m].map(([k, p]) => { const [c, w] = k.split('|'); return c.startsWith('fill:') ? `<path d="${p}" fill="${c.slice(5)}"/>` : `<path d="${p}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>` }).join('')).join('') }
}
const angle = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
const grow = (p, k) => { const c = p.reduce((q, v) => [q[0] + v[0] / p.length, q[1] + v[1] / p.length], [0, 0]); return p.map((v) => mix(c, v, k)) }
/** One stitched person in island dress. look: done, half (threads stop at the needle), gone (unpicked), plan (running stitch). */
const person = (h, name, x, y, s, dress, look = 'done', cutX = 0) => {
  const a = athlete(POSE[name]), M = (p) => move(p, x, y, s), [vest, sleeve, hose, sash] = dress, gap = Math.max(1.3, Math.min(1.85, 1.55 * s ** 0.35))
  const share = look === 'half' ? (px, py) => px < cutX + 5 * Math.sin(py * 0.7) : undefined
  const shapes = []
  const add = (p, col, ang, k = 1.08) => shapes.push([grow(M(p), k), col, ang])
  const leg = (l) => { add(l.foot, T.dark, 90); add(l.shin, T.cream, angle(l.knee, l.ankle) + 90, 1.1); add(l.thigh, hose, angle(l.hip, l.knee) + 90, 1.16) }
  const arm = (l) => { add(l.hand, T.skin, angle(l.elbow, l.wrist), 1.15); add(l.fore, T.skin, angle(l.elbow, l.wrist) + 90, 1.12); add(l.upper, sleeve, angle(l.shoulder, l.elbow) + 90, 1.26) }
  const n = a.p.neck, hp = a.p.hip, u = [hp[0] - n[0], hp[1] - n[1]], L = Math.hypot(...u), on = (t, k) => [n[0] + u[0] * t - (u[1] / L) * k, n[1] + u[1] * t + (u[0] / L) * k], tilt = angle(n, hp)
  leg(a.farLeg); arm(a.farArm); add(a.neck, T.skin, tilt + 90, 1); add(a.torso, vest, tilt + 90, 1.05); leg(a.nearLeg)
  add(curve([on(0.76, 9.6), on(0.76, 0), on(0.76, -9.6), on(0.98, -10.5), on(1, 0), on(0.98, 10.5)], true, 3), sash, tilt, 1)
  add(a.face, T.skin, 0, 1.03); add(a.hair, T.dark, 60, 1.06)
  const band = a.onHead(brush([[-8.5, -1], [-3, -7.4], [5.6, -7.2]], [3, 3.4, 3], { straight: true })); add(band, dress[4] ?? T.gold, 80, 1)
  arm(a.nearArm)
  for (const [p, col, ang] of shapes) {
    if (look === 'plan' || look === 'half') { h.next().add('fill:' + LINEN, 0, d(p)); h.line(p, ['#4a5f86'], 1.05, 3, 2.1, { close: true }) }
    if (look === 'gone') { h.next().add('fill:' + '#ebe0c8', 0, d(p)); const mid = p.reduce((q, v) => q + v[1] / p.length, 0) - y; h.satin(p, col.map((c) => fade(c)), ang, { gap: gap * 1.05, under: false, share: (px, py) => mid > 74 * s && py > y + (80 + 3 * Math.sin(px)) * s }); h.line(p, ['#8f7750'], 1.35, 0.3, 2.9, { close: true }); continue }
    if (look !== 'plan') { if (look === 'half') h.satin(p, col, ang, { gap, share, under: false }); else h.satin(p, col, ang, { gap }); h.line(p, [INK], s > 1.3 ? 1.25 : 0.85, 4.4, 0.25, { close: true, share }) }
  }
  const deco = (t, col) => { const c = M([on(t, 0)])[0]; for (const [i, j] of [[0, 0], [-1, -1], [1, 1], [1, -1], [-1, 1]]) h.next().cross(c[0] + i * 3 * s, c[1] + j * 3 * s, 3 * s, col) }
  if (look === 'done' || look === 'half') { h.tops = []; if (look === 'done' || M([on(0.36, 0)])[0][0] < cutX) deco(0.36, T.cream); h.next(); h.tops.forEach((t) => h.add(...t)); const e = M(a.onHead([[4.3, -1.3]]))[0]; if (look === 'done') h.next().add('fill:' + INK, 0, d(ellipse(e[0], e[1], 1.1 * s, 1.1 * s, 9))) }
  else if (look === 'plan') { const e = M(a.onHead([[4.3, -1.3]]))[0]; h.next().add('#4a5f86', 1.2, `M${r1(e[0] - 1.2)} ${r1(e[1])}h2.4`) }
}
const fade = (c) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.5 + [226, 214, 188][(i - 1) / 2] * 0.5).toString(16).padStart(2, '0')).join('')
const D1 = [T.red, T.cream, T.blue, T.gold, T.red], D2 = [T.green, T.cream, T.red, T.gold, T.red]
const linen = (h, seed, c = LINEN, a = '#d9caab', b = '#fdf8ea') => { const r = rng(seed); let slub = ''; for (let i = 0; i < h / 9; i++) { const x = r(-20, 380), y = Math.round(r(0, h) / 3) * 3 + 1; slub += `M${r1(x)} ${y}h${r1(r(12, 60))}` } let sl2 = ''; for (let i = 0; i < 50; i++) sl2 += `M${Math.round(r(0, 390) / 3) * 3 + 1} ${r1(r(0, h))}v${r1(r(10, 50))}`; return `<pattern id="w${seed}" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 0H6V6H0Z" fill="${c}"/><path d="M0 1.5H2.8M3.2 4.5H6" stroke="${b}" stroke-width="1.9"/><path d="M1.5 3.2V6M4.5 0V2.8" stroke="${b}" stroke-width="1.7" opacity=".7"/><path d="M0 3H6M0 0H6M3 0V6M0 0V6" stroke="${a}" stroke-width=".45"/></pattern>` + P(`M0 0H390V${h}H0Z`, `url(#w${seed})`) + S(slub, a, 1.3, 'opacity=".55"') + S(sl2, b, 1.3, 'opacity=".6"') }
const needle = (x, y, a, col = T.red[0], k = 1) => { const f = (p) => move(p, x, y, k, false, a); return S(d(f(curve([[34, 0], [44, -10], [40, -22], [24, -20], [26, -8], [50, -4], [64, -14]], false, 7)), false), col, 1.5) + P(f(curve([[0, 0], [14, -1.6], [34, -2.2], [38, 0], [34, 2.2], [14, 1.6]], true, 4)), '#8794a3', `stroke="#3e4a59" stroke-width=".8"`) + P(f(ellipse(33, 0, 2.6, 0.8, 10)), '#2a3441') + S(d(f([[6, -0.5], [26, -1]]), false), '#f4f7fa', 0.8) }
const strand = (x, y, a, col, l = 1) => S(d(move(curve([[0, 0], [7, -3], [11, 3], [18, 0], [21, -6]], false, 6), x, y, l, false, a), false), col, 1.3)
/** Aegean bird with a long tail, as on Skyros pillowcases. */
const bird = (h, x, y, s, flip, cols = [T.blue, T.red, T.gold], share) => { const f = (p) => move(p, x, y, s, flip); const g = Math.max(1.3, 1.6 * Math.min(s, 1)); const o = { gap: g, share }; const sg = flip ? -1 : 1
  for (const [i, c] of [[0, cols[1]], [1, cols[2]], [2, cols[0]]]) { const p = f(curve([[-10, -1 + i * 2], [-24, -9 + i * 6], [-40, -14 + i * 9], [-42, -8 + i * 9], [-26, -2 + i * 5], [-9, 5]], true, 5)); h.satin(p, c, sg * (12 - i * 14) + 90, o).line(p, [INK], 0.9, 4, 0.3, { close: true, share }) }
  const b = f(curve([[-13, 1], [-4, -8], [7, -9], [11, -17], [18, -20], [24, -15], [23, -8], [19, 0], [10, 9], [-3, 10]], true, 6)); h.satin(b, cols[0], sg * 60, o).line(b, [INK], 0.95, 4, 0.3, { close: true, share })
  const w = f(curve([[-9, 0], [-1, -5], [9, -3], [5, 4], [-4, 6]], true, 5)); h.satin(w, cols[1], sg * -20, o); h.line(f([[-5, 1.5], [5, -0.5]]), T.cream, 1.2, 2, 1.4)
  h.satin(f([[23, -15], [31, -12], [23, -10.5]]), cols[2], 0, o); h.line(f([[12, -20], [10, -26]]), cols[1], 1.5, 3, 0.3).line(f([[16, -21], [17, -28]]), cols[1], 1.5, 3, 0.3); h.line(f([[4, 10], [5, 17], [9, 17]]), T.gold, 1.3, 3, 0.3).line(f([[-1, 10], [0, 17], [4, 17]]), T.gold, 1.3, 3, 0.3); if (!share) h.next().add('fill:' + T.cream[2], 0, d(ellipse(...f([[18, -14]])[0], 2.2 * s, 2.2 * s, 10))).next().add('fill:' + INK, 0, d(ellipse(...f([[18.3, -14]])[0], 1.1 * s, 1.1 * s, 8))) }
const flower = (h, x, y, s, a, col = T.red) => { const f = (p) => move(p, x, y, s, false, a); h.line(f(curve([[0, 30], [2, 18], [0, 4]], false, 5)), T.green, 1.7, 4, 0.2); for (const k of [-1, 1]) h.satin(f(curve([[0, 22], [k * 9, 15], [k * 13, 6], [k * 4, 13]], true, 4)), T.green, a + k * 40, { gap: 1.5 }); for (const [t, c] of [[-46, 0], [-23, 1], [0, 0], [23, 1], [46, 0]]) h.satin(f(curve([[0, 4], [-3.6, -5], [-3, -12], [0, -9.5], [3, -12], [3.6, -5]], true, 3).map((p) => rot(p, t, [0, 4]))), c ? T.rose : col, a + t + 90, { gap: 1.5 }); h.satin(f(curve([[-5, 5], [0, 1], [5, 5], [3, 11], [-3, 11]], true, 3)), T.green, a, { gap: 1.5 }) }
const BIRD = ['.....##..', '#....###o', '##..####.', '.######..', '..#####..', '...o.o...'], FLOWER = ['..r.r..', '.rrorr.', '..rrr..', '...g...', '.g.g.g.', '..ggg..'], pal = { '#': T.blue, o: T.gold, r: T.red, g: T.green }
const camera = (h, x, y, s) => { const f = (p) => move(p, x, y, s); const b = f(curve([[-30, -13], [-14, -15], [-9, -23], [10, -23], [15, -15], [30, -13], [30, 21], [-30, 21]], true, 2)); h.satin(b, T.cream, 90, { gap: 1.9 }).line(b, T.gold, 2, 5, 0.3, { close: true }); h.satin(f(ellipse(0, 3, 15, 15)), T.night, 30, { gap: 1.7 }); for (let i = 0; i < 28; i++) { const a = (i * 360) / 28; h.next().add(T.gold[i % 3], 1.9, d(f([rot([10, 0], a), rot([15.5, 0], a)].map(([p, q]) => [p, q + 3])), false)) } h.satin(f(ellipse(0, 3, 6, 6)), T.blue, -20, { gap: 1.6 }); h.line(f([[-3, 0], [0, -1.5]]), T.cream, 1.6, 2.5, 0.3); h.satin(f([[19, -9], [25, -9], [25, -4], [19, -4]]), T.red, 0, { gap: 1.6 }) }
/** Felt patch held with blanket stitch. */
const patch = (h, x, y, w, ht, seed, felt, thread) => { const p = panel(x, y, w, ht, 9, 0.7, seed); h.next().add('fill:rgba(60,40,20,.28)', 0, d(p.map(([a, b]) => [a + 1.5, b + 2.5]))).next().add('fill:' + felt, 0, d(p)); const r = rng(seed); for (let i = 0; i < (w * ht) / 70; i++) { const a = x + 5 + r(0, w - 10), b = y + 5 + r(0, ht - 10), t = r(0, 6.28); h.next(); h.layer = 'felt' + seed; h.add('rgba(255,255,255,.09)', 0.8, `M${r1(a)} ${r1(b)}l${r1(4 * Math.cos(t))} ${r1(4 * Math.sin(t))}`) } h.layer = Math.round(seed * 1000 + x + y * 7); const c = [x + w / 2, y + ht / 2]; let acc = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); acc += L; if (acc > 6.5) { acc = 0; const n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; h.add(thread[i % 3], 1.4, `M${r1(a[0])} ${r1(a[1])}l${r1(n[0] * 6)} ${r1(n[1] * 6)}`) } } h.line(p, thread, 1.5, 6, 0.2, { close: true }) }
/** Bottom of the cloth: woven band with three stitched places and a knotted fringe. */
const icons = { Today: ['...#...', '#..#..#', '.#...#.', '..###..', '.#####.', '#######'], Calendar: ['##.##.##', '##.##.##', '........', '##.##.##', '##.##.##', '........', '##.##...', '##.##...'], Progress: ['......#', '.....##', '..#.#..', '.#.#...', '#......', '#......'] }
const NX = [75, 195, 315]
const hem = (h, on) => { h.next().add('fill:#9e1f26', 0, d(rough([...Array.from({ length: 58 }, (_, i) => [-4 + i * 7, 764]), [396, 826], [-4, 826]], 0.5, 5, 4))); for (let y = 766; y < 826; y += 2.4) h.next().add(y % 4.8 < 2.4 ? '#a8262d' : '#94191f', 1.3, `M-2 ${r1(y)}H392`); const z = (y, c) => { for (let x = -4; x < 394; x += 7) h.next().add(c[0], 1.5, `M${x} ${y + 3}l3.5 -5l3.5 5`) }; z(763, T.gold); z(827, T.gold); const i = Object.keys(icons).indexOf(on); h.next().add('fill:' + '#f3ead6', 0, d(panel(NX[i] - 50, 768, 100, 54, 5, 0.4, 4))).line(panel(NX[i] - 47, 771, 94, 48, 4, 0.3, 4), T.gold, 1.3, 4, 2, { close: true }); Object.entries(icons).forEach(([k, r], j) => h.chart(r, NX[j] - (r[0].length * 3) / 2, 774, 3, { '#': k === on ? T.blue : T.cream })); const r = rng(4); for (let x = 4; x < 390; x += 11) { h.next().add(T.red[1], 2.4, `M${x} 829q${r1(r(-1, 1))} 4 0 6`); for (const k of [-3, -1, 1, 3]) h.add(T.red[Math.abs(k) % 3], 1.3, `M${x} 834q${r1(k * 0.8)} 4 ${r1(k + r(-0.5, 0.5))} ${r1(10 + r(0, 3))}`) } }
const hemText = (on) => Object.keys(icons).map((k, i) => at(NX[i] - 50, 766, 100, 60, 'nav' + (k === on ? ' on' : ''), `<span>${k}</span>`, 'a', 'href="#"')).join('')
const run = (h, y, x0 = 20, x1 = 370, c = T.blue) => h.line([[x0, y], [x1, y]], c, 1.5, 5, 3.5)

// ---------------------------------------------------------------- Today: the three days ride on one ship
const A = new Hoop(3), DECK = 262
const cut = 214
const mast = [[262, 84], [266, DECK]], sail = curve([[268, 92], [318, 128], [352, 196], [336, 200], [268, 196]], true, 4)
A.line(sail, ['#9fb0c6'], 1.2, 4, 3, { close: true }); for (let i = 1; i < 6; i++) A.line([[268, 96 + i * 17], [268 + 14 + i * 13, 98 + i * 17]], ['#b8c4d3'], 1.1, 4, 3.5)
A.line([[263, 84], [266, DECK]], ['#a98d6a'], 2, 5, 1.5); A.line([[264, 88], [376, 226]], ['#a98d6a'], 1, 4, 2.5)
A.satin([[262, 84], [236, 76], [242, 84], [234, 92], [262, 95]], T.red, 6, { gap: 1.7 }).line([[262, 84], [236, 76], [242, 84], [234, 92], [262, 95]], [INK], 0.9, 4, 0.3, { close: true })
const hullTop = [[4, 238], [16, 256], [40, DECK], [195, DECK + 2], [340, DECK], [368, 252], [386, 228]]
const hull = [...curve(hullTop, false, 7), [384, 250], ...curve([[366, 284], [330, 300], [195, 304], [66, 300], [28, 286], [8, 260]], false, 6)]
A.satin(hull, T.brown, 0, { gap: 1.9, max: 22 }); const bandOf = (o, w) => brush(curve([[10, 247 + o], [40, DECK + 3 + o], [195, DECK + 6 + o], [340, DECK + 3 + o], [374, 251 + o]], false, 8), [w, w], { straight: true }); A.satin(bandOf(4, 9), T.gold, 90, { gap: 1.7 }); A.satin(bandOf(17, 8), T.blue, 90, { gap: 1.7 }); A.line(hull, [INK], 1.4, 5, 0.3, { close: true })
for (let i = 0; i < 15; i++) { const x = 40 + i * 22; A.next(); A.tops = []; const y = DECK + 10 + (Math.abs(i - 7) < 5 ? 0.5 : -0.8); for (const [a, b] of [[0, 0], [-1, 0], [1, 0], [0, -0.9], [0, 0.9]]) A.cross(x + a * 2.7, y + b * 2.7, 2.9, T.red); A.next(); A.tops.forEach((t) => A.add(...t)) }
for (let i = 0; i < 13; i++) { const x = -6 + i * 32, w = curve([[x, 309], [x + 8, 300], [x + 18, 298], [x + 24, 303], [x + 19, 306], [x + 24, 310], [x + 34, 309], [x + 34, 314], [x, 314]], true, 4); A.satin(w, i % 2 ? T.blue : T.night, 20, { gap: 1.6 }) }
person(A, 'pull', 44, DECK - 172, 1.72, D2, 'gone'); person(A, 'push', 182, DECK - 184, 1.86, D1, 'half', cut); person(A, 'sit', 330, DECK - 134, 1.36, D2, 'plan')
// calorie border: counted crosses, stitched up to the needle
const W1 = ['#..........#..', '##...oo...##..', '.##.o##o.##...', '..###..###....', '...##..##.....', 'rrrrrrrrrrrrrr'], share1 = 20 + (350 * 1240) / 2550
const s0 = 3.57, wide = (r) => r.map((q) => q.repeat(7))
A.chart(wide(W1), 20, 466, s0, pal, { share: (x) => x < share1, bare: '#6f7c96' })
for (let i = 0; i < 19; i++) { const x = 29 + i * 18.45, on = i < 10; for (const k of [-1, 1]) { const p = curve([[x - 7, 540], [x, 540 + k * 7.5], [x + 8, 540 + k * 3], [x + 2, 540 + k * 0.5]], true, 4); on ? A.satin(p, k > 0 ? T.green : i % 3 === 1 ? T.red : T.gold, k * 50, { gap: 1.5 }) : A.line(p, ['#6b7a95'], 1, 2.2, 1.9, { close: true }) } }
patch(A, 20, 576, 350, 88, 5, '#a8222a', T.gold); camera(A, 80, 621, 1.12); patch(A, 248, 352, 122, 48, 9, '#f8f1e0', T.blue); hem(A, 'Today')
const holesX = strand(40, 150, 100, T.green[0]) + strand(52, 210, 60, T.red[0], 0.9) + strand(28, 236, 150, '#b9905e', 0.8)
const s1 = art(linen(844, 1) + A.out() + holesX + needle(cut + 8, 196, -38, T.red[0]) + needle(share1 + 2, 484, -7, T.blue[0], 0.62)) +
  at(20, 12, 270, 0, 'h1', 'Wednesday 23 December', 'h1') + at(20, 42, 350, 0, '', 'Gaining: 58.0 kg now, 64 kg goal', 'p') + at(290, 15, 80, 0, 'word r', 'Evexia') +
  at(14, 317, 110, 0, 'day', 'Tue, missed') + at(120, 317, 150, 0, 'day on c', 'Wed, today') + at(290, 317, 86, 0, 'day r', 'Thu, rest') +
  at(20, 341, 230, 0, 'h2', 'Push day at home, 25 min', 'h2') + at(20, 368, 210, 0, 'tight', moves()) + at(248, 352, 122, 48, 'btn', 'Mark as done', 'button') +
  at(20, 434, 350, 0, 'row', '<span>Eaten, about</span><span><b>1,240</b> of 2,550 kcal</span>') + at(20, 500, 350, 0, 'row', '<span>Protein, about</span><span><b>52</b> of 95 g</span>') +
  at(20, 576, 350, 88, 'btn big', '<span style="position:absolute;left:128px;top:29px">Take a food photo</span>', 'button') + at(100, 684, 190, 44, 'link', 'Type it instead', 'button') + hemText('Today')

// ---------------------------------------------------------------- Check your meal: a Skyros plate between two birds
const rice = (h, x, y, r) => { const p = rough(ellipse(x, y, r, r * 0.86, 40), r * 0.05, 4, 5); h.satin(p, T.cream, 24, { gap: 1.7, max: 9 }).line(p, ['#b9a27a'], 1.2, 4, 0.3, { close: true }); const g = rng(6); for (let i = 0; i < r; i++) { const a = i * 137.5, t = Math.sqrt((i + 0.5) / r) * r * 0.8, q = rot([t, 0], a), k = g(0, 3); h.next().add('#c3ae87', 1.1, `M${r1(x + q[0])} ${r1(y + q[1] * 0.86)}l${r1(3.2 * Math.cos(k))} ${r1(3.2 * Math.sin(k))}`) } }
const egg = (h, x, y, r) => { const p = rough(ellipse(x, y, r, r * 0.88, 40), r * 0.09, 33, 6); h.satin(p, T.cream, -30, { gap: 1.7, max: 9 }).line(p, ['#b98a3a'], 1.3, 4, 0.3, { close: true }); const y2 = ellipse(x + 1, y, r * 0.46, r * 0.46, 26); h.satin(y2, T.gold, 40, { gap: 1.6 }).line(y2, T.amber, 1.1, 3, 0.3, { close: true }) }
const stew = (h, x, y, r) => { const p = rough(ellipse(x, y, r, r * 0.78, 40), r * 0.05, 12, 5); h.satin(p, T.brown, 8, { gap: 1.7, max: 10 }).line(p, T.dark, 1.3, 4, 0.3, { close: true }); [[-0.42, -0.2, -12], [0.42, -0.18, 24], [0.02, 0.32, 4]].forEach(([a, b, t]) => { const c = move(curve([[-16, -4], [-8, -11], [6, -11], [16, -5], [15, 6], [4, 11], [-10, 10], [-17, 4]], true, 6), x + a * r, y + b * r, r / 42, false, t); h.satin(c, T.amber, t + 70, { gap: 1.6 }).line(c, T.dark, 0.9, 3, 0.3, { close: true }) }); h.satin(move(curve([[-12, 0], [-2, -5], [12, 0], [-2, 5]], true, 5), x + r * 0.46, y + r * 0.44, r / 44, false, -28), T.green, 30, { gap: 1.5 }) }
const ring = (h, r0, r1b, col, n) => { for (let i = 0; i < n; i++) { const a = (i * 360) / n; h.layer = 'ring' + r0; h.add(col[Math.floor(h.rr() * 3)], r1((2 * Math.PI * r1b) / n * 0.9), d([rot([r0 + h.rr(-0.4, 0.4), 0], a), rot([r1b + h.rr(-0.4, 0.4), 0], a)].map(([p, q]) => [p + 195, q + 186]), false)) } h.layer = r0 * 100 }
const B = new Hoop(8)
bird(B, 48, 118, 0.9, false); bird(B, 342, 118, 0.9, true); flower(B, 36, 252, 1.05, -8); flower(B, 354, 252, 1.05, 8)
B.next().add('fill:' + '#faf4e6', 0, d(ellipse(195, 186, 116, 116, 90))); ring(B, 108, 116, T.blue, 300); ring(B, 80, 83, T.blue, 230); ring(B, 103, 105.5, T.red, 270)
for (let i = 0; i < 16; i++) { const f = (p) => p.map(([a, b]) => rot([a, b - 93], i * 22.5)).map(([a, b]) => [a + 195, b + 186]); if (i % 2) { B.satin(f(curve([[0, -7], [5, 0], [0, 8], [-5, 0]], true, 4)), T.gold, i * 22.5, { gap: 1.5 }); B.line(f([[0, -4], [0, 5]]), T.red, 1.4, 3, 1) } else { for (const [t, c] of [[-50, T.red], [0, T.rose], [50, T.red]]) B.satin(f(curve([[0, 4], [-3.6, -3], [0, -9], [3.6, -3]], true, 4).map((p) => rot(p, t, [0, 4]))), c, i * 22.5 + t + 90, { gap: 1.5 }); B.satin(f(curve([[-11, 3], [-4, 4], [0, 8], [4, 4], [11, 3], [0, 10]], true, 3)), T.green, i * 22.5, { gap: 1.5 }) } }
rice(B, 165, 164, 38); egg(B, 231, 160, 28); stew(B, 203, 214, 42)
B.chart([('#.o.').repeat(28), ('.#.#').repeat(28)], 4, 312, 3.42, { '#': T.blue, o: T.red })
patch(B, 9, 420, 372, 100, 6, '#f5d68f', T.red); rice(B, 44, 368, 20); stew(B, 47, 464, 23); egg(B, 44, 562, 20)
for (const [y, q] of [[346, 0], [438, 1], [538, 0]]) { B.next().add('fill:#fffaf0', 0, d(panel(290, y, 80, 44, 5, 0.5, y))).line(panel(290, y, 80, 44, 5, 0.5, y), q ? T.red : T.blue, q ? 2.2 : 1.5, 5, q ? 0.5 : 1.6, { close: true }) }
// dark cloth sewn on below
const seam = rough([...Array.from({ length: 58 }, (_, i) => [-4 + i * 7, 606]), [396, 850], [-4, 850]], 0.7, 8, 5)
const C1 = new Hoop(12); C1.line([[0, 612], [390, 612]], T.gold, 1.7, 6, 4); C1.chart([('..#....').repeat(16), ('.#o#..o').repeat(16), ('..#....').repeat(16)], 0, 828, 3.48, { '#': T.gold, o: T.red }); patch(C1, 20, 704, 208, 58, 7, '#a8222a', T.gold); C1.line(panel(241, 705, 128, 56, 7, 0.5, 3), T.cream, 1.7, 5, 3, { close: true })
const s2 = art(linen(844, 2) + B.out() + `<clipPath id="nc"><path d="${d(seam)}"/></clipPath><g clip-path="url(#nc)">${linen(844, 7, '#1f3158', '#172646', '#273c68')}</g>` + C1.out()) +
  at(8, 5, 44, 44, '', `<svg width="44" height="44">${new Hoop(2).chart(['...##', '..##.', '.##..', '##...', '.##..', '..##.', '...##'], 14, 11, 3.3, { '#': [INK, INK, '#33415f'] }).out()}</svg>`, 'button', 'aria-label="Back"') + at(52, 12, 300, 0, 'h1', 'Check your meal', 'h1') +
  [[338, 'White rice, cooked', '240 to 280 kcal', 'USDA', 200], [429, 'Chicken adobo', '270 to 390 kcal', 'Our recipe, estimated', 150, 1], [530, 'Egg, fried', '80 to 100 kcal', 'USDA', 46]].map(([y, n, k, src, g, q]) => at(82, y, 206, 0, 'food', `<h3>${n}</h3><p>${k}</p>${q ? '<p class="q">Not sure, please check</p>' : ''}<p>Source: ${src}</p>`) + at(290, y + (q ? 9 : 8), 80, 44, 'gr', `<input aria-label="${n}, grams" value="${g}"><span>g</span>`, 'label')).join('') +
  at(20, 624, 350, 0, 'tot', '<div class="row"><span>Total</span><b>590 to 770 kcal</b></div><div class="row"><span>Protein</span><b>36 to 46 g</b></div>') + at(20, 704, 208, 58, 'btn lt', 'Save meal', 'button') + at(240, 704, 130, 58, 'btn lt', 'Add a food', 'button') + at(50, 787, 290, 0, 'note c', 'Estimate only, not medical advice.', 'p')

// ---------------------------------------------------------------- Calendar: a sampler, one motif a day
const X = [28, 80, 146, 220, 269, 320, 362], g3 = 192, E1 = new Hoop(21)
E1.satin(rough([...Array.from({ length: 57 }, (_, i) => [-2 + i * 7, g3]), [394, g3 + 6], [-2, g3 + 6]], 0.5, 3, 4), T.green, 80, { gap: 1.9 })
person(E1, 'squat', X[0] - 2, g3 - 104, 1.04, D2); person(E1, 'pull', X[1], g3 - 112, 1.12, D2, 'gone'); person(E1, 'push', X[2] - 2, g3 - 105, 1.05, D1, 'half', 158);[['sit', 0.92], ['lunge', 0.96], ['walk', 1.06], ['lean', 0.76]].forEach(([n, s], i) => person(E1, n, X[i + 3] - 2, g3 - 99.5 * s, s, D2, 'plan'))
E1.chart([('#.o.').repeat(28), ('.#.#').repeat(28)], 4, 238, 3.42, { '#': T.blue, o: T.red })
let loose = ''
for (let n = 1; n <= 31; n++) {
  const x = 39 + (n % 7) * 52, y = 318 + Math.floor(n / 7) * 46, k = dayState(n), cs = 2.700
  const bp = { '#': [T.blue, T.red, T.green][n % 3], o: T.gold }
  if (k === 'today') { patch(E1, x - 25, y - 22, 50, 51, 3, '#f5d68f', T.red); E1.chart(BIRD, x - 12, y + 4, cs, { '#': T.red, o: T.blue }, { share: (a, b, i) => i < 5, bare: '#6b5a3c' }) }
  else if (k === 'done') E1.chart(BIRD, x - 12, y + 4, cs, bp)
  else if (k === 'rest') E1.chart(FLOWER, x - 9.5, y + 3, cs, pal)
  else if (k === 'missed') { E1.chart(BIRD, x - 12, y + 4, cs, { '#': ['#a99', '#b5a58c', '#c4b59b'] }, { share: (a, b, i, j) => (i * 7 + j * 5 + n) % 4 === 0, bare: '#a8987a' }); loose += strand(x + 2, y + 12, 20 + n, '#a08a68', 0.8) }
  else E1.chart(BIRD, x - 12, y + 4, cs, bp, { share: () => false, bare: '#5d6b88' })
}
run(E1, 550, 8, 382, T.red); patch(E1, 246, 640, 124, 50, 8, '#a8222a', T.gold); flower(E1, 350, 584, 0.95, 10); hem(E1, 'Calendar')
const s3 = art(linen(844, 3) + E1.out() + loose + strand(72, 120, 100, T.green[0], 0.7)) +
  at(20, 12, 350, 0, 'h1', '21 to 27 December', 'h1') + [['Mon', 'Done'], ['Tue', 'Missed'], ['Wed', 'Today'], ['Thu', 'Rest'], ['Fri', 'Legs'], ['Sat', 'Walk'], ['Sun', 'Rest']].map(([a, b], i) => at(X[i] - 30, 201, 60, 0, 'dl c' + (i === 2 ? ' on' : ''), `<b>${a}</b><br>${b}`)).join('') +
  at(20, 250, 300, 0, 'h2', 'December 2026', 'h2') + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((t, i) => at(14 + i * 52, 279, 50, 0, 'wd c', t)).join('') +
  Array.from({ length: 31 }, (_, i) => i + 1).map((n) => { const k = dayState(n); return at(14 + (n % 7) * 52, 300 + Math.floor(n / 7) * 46, 50, 44, 'cell' + (n === 23 ? ' sel' : ''), n, 'button', `aria-label="${n} December, ${k === 'next' ? 'upcoming' : k}"`) }).join('') +
  at(20, 566, 300, 0, 'h2', 'Wednesday 23 December', 'h2') + at(20, 594, 300, 0, '', 'Push day at home, 25 min', 'p') + at(20, 630, 208, 0, '', moves()) + at(246, 640, 124, 50, 'btn lt', 'Mark as done', 'button') + hemText('Calendar')

page('greek-5-embroidery.html', 'Greek 5, Island embroidery', `
body{font-family:Cabin,"Trebuchet MS",Corbel,sans-serif;color:${INK};font-size:15px;font-variant-numeric:lining-nums}
.h1{font-size:21px;font-weight:700;line-height:1.3;white-space:nowrap}.h2{font-size:17px;font-weight:700;line-height:1.3;white-space:nowrap}.word{font-size:18px;font-weight:700;color:#97191f}
.day{font-size:13.5px;white-space:nowrap}.on{font-weight:700}.moves li{height:24px}.tight .moves li{height:21px}.moves b{font-weight:700}.row b{font-size:21px}
.btn{font-weight:700;font-size:15px;white-space:nowrap}.btn.big{font-size:21px;color:#fff6e4}.lt,.btn.lt{color:#fff6e4}.link{font-size:15px;font-weight:700;text-decoration:underline;text-underline-offset:4px}
.nav{text-align:center;text-decoration:none;color:#fff6e4;font-size:13.5px;font-weight:700;padding-top:33px}.nav.on{color:${INK}}
.food h3{font-size:16px;font-weight:700;line-height:20px}.food p{font-size:14px;line-height:19px;white-space:nowrap}.food .q{color:#8e151b;font-weight:700}.gr{display:flex;align-items:center;justify-content:center;gap:4px;font-size:16px}.gr input{width:36px;font-weight:700;text-align:right}
.tot{color:#fff6e4}.tot .row{height:35px}.tot b{font-size:23px}.tot .row+.row b{font-size:18px}.note{font-size:14px;color:#fff6e4}
.dl{font-size:13px;line-height:17px}.wd{font-size:13.5px}.cell{font-size:14.5px;font-weight:700;line-height:18px;padding-bottom:24px}`,
  [['today', s1], ['food-check', s2], ['calendar', s3]], { wall: '#a9866b' })
