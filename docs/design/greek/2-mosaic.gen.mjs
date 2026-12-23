// Direction 2: a floor of small stones. What is done is laid; what is to come is only drawn on the mortar.
import { G, P, S, athlete, at, art, brush, curve, d, dayState, ellipse, mix, move, moves, page, panel, POSE, rng, rot, rough, r1 } from './lib.mjs'
import { Floor, pick } from './stones.mjs'
const INK = '#1e2a30', MORTAR = '#cdbfa6', SINO = '#a14a2c', PALE = '#ede5d5'
const pal = (...c) => ({ rr }) => pick(c, rr)
const cream = pal('#ece3d2', '#efe7d8', '#e8decb', '#f1eadd', '#e5dbc8')
const night = pal('#1d3646', '#213d4e', '#1a303f', '#284a5b', '#17293a')
const sea = pal('#1e4a5f', '#1b4458', '#225268', '#1a3f52', '#24566b')
const gold = pal('#dca63f', '#e2af4b', '#d69d36', '#e8bb5e')
const foamC = pal('#efe8da', '#e4dccb', '#f6f1e6')
const blue = pal('#235d77', '#1d4f67', '#2d6d86', '#1a455b')
const redS = pal('#a5452b', '#b65236', '#93391f')
const green = pal('#4c6b4a', '#5d7f58', '#3d5a40')
const dark = pal('#3b2418', '#2e1b13', '#4a2d1d')
const skin = ({ gx, gy, d, rr }) => { const l = gx * 0.45 + gy * 0.9; return d < 5.5 && l > 0.35 ? pick(['#e9bd8c', '#e2b07c', '#efc99d'], rr) : d < 5 && l < -0.3 ? pick(['#a8653c', '#b26e43', '#9b5a34'], rr) : pick(['#cf8f5d', '#c98753', '#d79a69'], rr) }
const skinFar = pal('#9b5a34', '#8d4f2d', '#a8653c')
const hairC = pal('#2a1a14', '#3a241a', '#221510')
const cloth = ({ gx, gy, rr }) => (gy > 0.3 ? pick(['#e6b95a', '#ddaa45'], rr) : pick(['#cf9430', '#c4872a', '#ddaa45'], rr))
const top = ({ x, y, rr, gx }) => pick(gx < -0.4 ? ['#cfc6b4', '#c3b9a5'] : ['#efe8da', '#e6dece', '#f5f0e4'], rr)
const shapeOf = (n, x, y, s) => { const a = athlete(POSE[n]); const T = (p) => move(p, x, y, s); const l = (q) => [q.thigh, q.shin, q.foot].map(T), r = (q) => [q.upper, q.fore, q.hand].map(T); return { a, T, farLeg: l(a.farLeg), nearLeg: l(a.nearLeg), farArm: r(a.farArm), nearArm: r(a.nearArm), torso: T(a.torso), neck: T(a.neck), face: T(a.face), hair: T(a.hair) } }
const clothOf = (f, s) => { const { a, T } = f; const h = a.nearLeg.hip, k = a.nearLeg.knee, n = a.p.neck; const on = (p, q) => (t, w) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; return [p[0] + u[0] * t * l + u[1] * w, p[1] + u[1] * t * l - u[0] * w] }; const A = on(n, a.p.hip), B = on(h, k); return T(curve([A(0.78, 7.4), A(0.86, 0), A(0.78, -7), A(1, -9), B(0.18, -8.6), B(0.52, -7), B(0.58, 0), B(0.52, 8), B(0.14, 8.2)], true, 5)) }
const bunOf = (f) => f.T(f.a.onHead(curve([[-7, -5.6], [-9.6, -9.6], [-14, -8.8], [-15, -4.8], [-12, -2], [-8, -2.4]], true, 4)))
/** Lay one person. st: stone size, w: outline half width. */
const person = (F, n, x, y, s, { st = 2.9, w = 2.6, keep, bun, clip } = {}) => {
  const f = shapeOf(n, x, y, s), e = { edge: '#2a1810', edgeW: w, clip, keep }
  const part = (p, colour, under, size = st) => F.add(p, { size, colour, under, ...e })
  for (const p of [f.farArm[2], f.farArm[1], f.farArm[0], f.farLeg[2], f.farLeg[1], f.farLeg[0]]) part(p, skinFar, '#6f3b20')
  part(f.neck, skin, '#a8653c'); part(f.torso, top, '#b9ae99'); for (const p of [f.nearLeg[2], f.nearLeg[1], f.nearLeg[0]]) part(p, skin, '#a8653c')
  part(clothOf(f, s), cloth, '#9c6a1c')
  if (bun) part(bunOf(f), hairC, '#170f0b', st * 0.9)
  part(f.face, skin, '#a8653c', st * 0.86); part(f.hair, hairC, '#170f0b', st * 0.9)
  for (const p of [f.nearArm[2], f.nearArm[1], f.nearArm[0]]) part(p, skin, '#a8653c')
  return f
}
const eye = (f, s) => P(f.T(f.a.onHead(ellipse(4.4, -1.4, 1.5, 1.1, 10))), '#f4ead8') + P(f.T(f.a.onHead(ellipse(4.8, -1.4, 0.85, 0.95, 10))), '#1d120d') + P(f.T(f.a.onHead(brush([[2, -3.4], [4.4, -4.1], [6.2, -3.2]], [0.4, 1.1, 0.4]))), '#1d120d')
/** The maker's red drawing on wet mortar. */
const drawn = (n, x, y, s, w = 1.3, bun) => { const f = shapeOf(n, x, y, s); const g = (p) => P(p, '#d8ccb5', `stroke="${SINO}" stroke-width="${w}" stroke-linejoin="round"`); return [...f.farArm.toReversed(), ...f.farLeg.toReversed(), f.neck, f.torso, ...f.nearLeg.toReversed(), clothOf(f, s), ...(bun ? [bunOf(f)] : []), f.face, f.hair, ...f.nearArm.toReversed()].map(g).join('') + S(f.T(f.a.onHead([[3, -1], [6, -1.4]])), SINO, w) }
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
const loose = (x0, y0, w, h, n, seed, cols) => { const rr = rng(seed); let o = ''; for (let i = 0; i < n; i++) { const x = x0 + rr(0, w), y = y0 + rr(0, h), a = rr(0, 90), s = rr(2, 3.2); const q = [[-s, -s], [s, -s * 0.8], [s * 0.9, s], [-s, s * 0.9]].map((p) => rot(p, a)).map(([p, t]) => [x + p, y + t]); o += P(q.map(([p, t]) => [p + 1, t + 1.4]), '#8a7b62', 'opacity=".55"') + P(q, cols[i % cols.length]) } return o }
const mortarMarks = (x, y, w, h, seed) => { const rr = rng(seed); let o = ''; for (let i = 0; i < (w * h) / 260; i++) o += P(rough(ellipse(x + rr(0, w), y + rr(0, h), rr(0.4, 1.4), rr(0.4, 1.1), 7), 0.3, i, 1), i % 2 ? '#b3a488' : '#ddd2bd'); return o }
/** Two-strand knotted border, laid in stones. */
const knot = (F, x0, x1, y, h, keep, clip, upto = 1e9) => {
  const L = h * 1.55, st = 2.9
  F.add(rect(x0, y - 2, x1 - x0, h + 4), { size: 3.2, colour: night, keep, follow: 0 })
  for (let i = 0; i < Math.round((x1 - x0) / L); i++) for (const k of [0, 1]) {
    const x = x0 + (i + 0.5) * L; const sgn = (i + k) % 2 ? 1 : -1
    if (x > upto) continue
    const p = brush(curve([[x - L * 0.52, y + h / 2 + sgn * -h * 0.33], [x - L * 0.2, y + h / 2 + sgn * -h * 0.2], [x + L * 0.2, y + h / 2 + sgn * h * 0.2], [x + L * 0.52, y + h / 2 + sgn * h * 0.33]], false, 5), [st * 2, st * 2], { straight: true })
    F.add(p, { size: st, colour: k ? redS : foamC, keep, under: k ? '#6d2a18' : '#a89f8b', clip })
  }
}
const waveShape = (x, y, w, h) => curve([[0, 1], [0.14, 0.86], [0.24, 0.42], [0.42, 0.08], [0.66, 0], [0.88, 0.14], [0.93, 0.42], [0.76, 0.6], [0.62, 0.52], [0.66, 0.4], [0.6, 0.32], [0.5, 0.46], [0.52, 0.72], [0.7, 0.9], [1.02, 1]].map(([a, b]) => [x + a * w, y + b * h]), true, 4)
const dolphinShape = (x, y, s, flip, deg = 0) => { const f = (p) => move(p, x, y, s, flip, deg); return { body: f(curve([[-30, 3], [-20, -7], [-7, -13], [4, -12], [15, -7], [24, 2], [30, 4], [36, -1], [38, 6], [35, 13], [28, 10], [18, 8], [6, 6], [-8, 7], [-20, 7]], true, 6)), belly: f(curve([[-29, 4], [-18, 2], [-4, 1], [10, 2], [20, 5], [6, 6.5], [-8, 8], [-20, 8]], true, 6)), fin: f(curve([[0, -12], [5, -20], [9, -20], [9, -10]], true, 5)), flip: f(curve([[-8, 5], [-4, 6], [-3, 14], [-8, 16]], true, 5)), eye: f([[-20, -2.5]])[0] } }
const dolphin = (F, x, y, s, flip, deg, st = 2.6) => { const q = dolphinShape(x, y, s, flip, deg), o = { edge: '#0f2430', edgeW: 3 }; for (const p of [q.fin, q.flip, q.body]) F.add(p, { size: st, colour: pal('#5b93a5', '#6ea5b4', '#4b8093', '#84b6c1'), under: '#2f5b6d', ...o }); F.add(q.belly, { size: st, colour: foamC, under: '#a9a896' }); return P(ellipse(q.eye[0], q.eye[1], 1.9 * s, 1.9 * s, 12), '#f4ead8') + P(ellipse(q.eye[0], q.eye[1], 1.1 * s, 1.1 * s, 10), '#14100e') }
const camera = (F, x, y, s) => { const f = (p) => move(p, x, y, s); const st = 3.1; const b = f(curve([[-28, -13], [-15, -14.5], [-11, -21], [9, -21], [13, -14.5], [28, -13], [29, 4], [28, 20], [0, 21], [-28, 20], [-29, 4]], true, 5)); F.add(b, { size: st, colour: night, under: '#0d1c26', edge: '#efe8da', edgeW: 4 }); F.add(f(ellipse(0, 3, 16, 16)), { size: st, colour: foamC, under: '#b5ad9b' }); F.add(f(ellipse(0, 3, 12.2, 12.2)), { size: st, colour: blue, under: '#123646' }); F.add(f(ellipse(0, 3, 5.5, 5.5)), { size: 2.6, colour: gold, under: '#9c6a1c' }); F.add(f(rect(18, -9.5, 6.5, 6)), { size: 3, colour: redS, under: '#6d2a18' }) }
const slab = (x, y, w, h, seed, fill = '#f7f2e8', edge = '#9b8b70', sw = 1.4) => P(panel(x, y, w, h, 4, 0.5, seed), fill, `stroke="${edge}" stroke-width="${sw}"`)
const pale = (F, x, y, w, h) => F.add(rect(x, y, w, h), { size: 9, colour: cream, follow: 0 })
const NAVX = [78, 195, 312]
const cutBit = (p, c) => P(rough(p, 0.35, Math.round(p[0][0]) + 3, 2), c)
const wedge = (cx, cy, r0, r1b, a0, a1) => [...Array.from({ length: 4 }, (_, i) => [r1b, a0 + ((a1 - a0) * i) / 3]), ...Array.from({ length: 4 }, (_, i) => [r0, a1 - ((a1 - a0) * i) / 3])].map(([r, a]) => [cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)])
/** Icons are cut pieces of stone set side by side. */
const navIcon = {
  Today: (x, y, c) => [180, 216, 252, 288, 324].map((a) => cutBit(wedge(x, y + 6, 3, 9.5, a + 2, a + 34), c)).join('') + [198, 234, 270, 306, 342].map((a) => cutBit(wedge(x, y + 6, 12.5, 17, a - 5, a + 5), c)).join('') + [0, 1, 2, 3].map((i) => cutBit(rect(x - 15 + i * 7.7, y + 8.5, 6.7, 3.2), c)).join(''),
  Calendar: (x, y, c) => Array.from({ length: 11 }, (_, i) => cutBit(rect(x - 15 + (i % 4) * 7.8, y - 11 + Math.floor(i / 4) * 7.8, 6.4, 6.4), c)).join(''),
  Progress: (x, y, c) => [[-9, 12, -6, 5], [-6, 4, -2, -2], [-1, -3, 4, -8], [5, -9, 11, -13]].map(([a, b, e, f]) => cutBit(brush([[x + a, y + b], [x + e, y + f]], [3, 3], { straight: true }), c)).join('') + [[-11, 0, 48], [5, 3, 6], [-4, -9, 70]].map(([a, b, t]) => [cutBit(move([[-7, 0], [0, -4], [8, 0], [0, -0.5]], x + a, y + b, 1, false, t), c), cutBit(move([[-7, 0.8], [0, 0.5], [8, 0.8], [0, 4.5]], x + a, y + b, 1, false, t), c)].join('')).join(''),
}
const navText = (on, y) => Object.keys(navIcon).map((n, i) => at(NAVX[i] - 50, y, 100, 62, 'nav' + (n === on ? ' on' : ''), `<span>${n}</span>`, 'a', 'href="#"')).join('')
const navArt = (F, on, y) => Object.keys(navIcon).forEach((n, i) => { if (n === on) F.add(panel(NAVX[i] - 50, y, 100, 62, 5, 0.3, 3), { size: 7, colour: cream, follow: 2, under: '#ddd2bf' }) })
const navPieces = (on, y) => Object.keys(navIcon).map((n, i) => navIcon[n](NAVX[i], y + 22, n === on ? '#1d4f67' : '#efe8da')).join('')
const seaTop = (y, seed) => { const rr = rng(seed); const p = []; for (let i = 0; i <= 13; i++) p.push([i * 30, y + rr(-3, 3)]); return [...curve(p, false, 5), [390, 844], [0, 844]] }

// ---------------------------------------------------------------- Today
const edge = 196
const rrE = rng(77), ragged = Array.from({ length: 60 }, () => rrE(-9, 10))
const laid = (x, y) => (x < edge + ragged[Math.floor(y / 5) % 60] ? 1 : 0)
const worn = (x, y) => (laid(x, y) ? (x < 74 + ragged[(Math.floor(y / 5) + 9) % 60] * 0.7 ? 0.34 + 0.2 * Math.sin(x * 0.12 + y * 0.09) : 1) : 0)
let E1 = ''
const clipE = (id, e, y0, k = 1, xm = 0) => `<clipPath id="${id}"><path d="M${xm} ${y0}${Array.from({ length: 50 }, (_, i) => `L${r1(e + ragged[Math.floor((y0 + i * 5) / 5) % 60] * k - 2)} ${y0 + i * 5}L${r1(e + ragged[Math.floor((y0 + i * 5) / 5) % 60] * k - 2)} ${y0 + i * 5 + 5}`).join('')}L${xm} ${y0 + 250}Z"/></clipPath>`
const F1 = new Floor(0, 0, 390, 844, 5)
pale(F1, 0, 0, 390, 844)
F1.add(rect(0, 84, 390, 196), { size: 5.6, colour: night, keep: worn, follow: 2 })
F1.add([[0, 262], ...curve([[0, 258], [60, 254], [130, 260], [200, 255], [280, 260], [340, 254], [390, 258]], false, 5), [390, 280], [0, 280]], { size: 4.6, colour: pal('#8a6a45', '#9b7a52', '#7a5c3b'), keep: worn, follow: 2 })
knot(F1, 0, 390, 82, 13, worn, 'c1'); knot(F1, 0, 390, 268, 13, worn, 'c1')
const m = person(F1, 'pull', 38, 262 - 100, 1.0, { keep: worn, clip: 'none' }), p1 = person(F1, 'push', 188, 262 - 146, 1.48, { st: 3.2, keep: worn, clip: 'c1' })
const wv = (x0, x1, y, h, n, share, F) => { const w = (x1 - x0) / n, c = x0 + (x1 - x0) * share, k = (x) => (x < c ? 1 : 0); let o = ''; F.add(rect(x0, y - 3, x1 - x0, h + 9), { size: 3.4, colour: foamC, keep: k, follow: 0 }); for (let i = 0; i < n; i++) { const s = waveShape(x0 + i * w, y, w, h); F.add(s, { size: 2.6, colour: blue, keep: k, ...(x0 + i * w < c - w ? { under: '#123646' } : {}) }); o += S(d(s), SINO, 1.1, x0 + i * w > c - w ? '' : 'opacity="0"') } F.add(rect(x0, y + h, x1 - x0, 5), { size: 4, colour: gold, keep: k, follow: 0 }); return P(rect(x0 - 3, y - 6, x1 - x0 + 6, h + 14), MORTAR) + mortarMarks(c, y - 4, x1 - c, h + 9, 5) + o + S(`M${c} ${y + h}H${x1}M${c} ${y + h + 5}H${x1}`, SINO, 1) }
const w1 = wv(20, 370, 474, 20, 13, 1240 / 2550, F1)
F1.parts.length // the bead chain for protein
const beads = (x0, x1, y, n, share, F) => { const w = (x1 - x0) / n; let o = P(rect(x0 - 3, y - 9, x1 - x0 + 6, 18), MORTAR); F.add(rect(x0, y - 7, x1 - x0, 14), { size: 3.2, colour: foamC, keep: (x) => (x < x0 + (x1 - x0) * share ? 1 : 0), follow: 0 }); for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * w, on = (i + 0.7) / n < share; const s = curve([[x - w * 0.47, y], [x, y - 6.5], [x + w * 0.47, y], [x, y + 6.5]], true, 6); if (on) F.add(s, { size: 2.6, colour: i % 3 === 2 ? gold : green, under: i % 3 === 2 ? '#9c6a1c' : '#2c4430' }); else o += S(d(s), SINO, 1.1) } return o }
const b1 = beads(20, 370, 551, 15, 52 / 95, F1)
F1.add(panel(20, 590, 350, 84, 6, 0.5, 4), { size: 5.4, colour: gold, follow: 2 }); F1.line(panel(20, 590, 350, 84, 6, 0.5, 4), 2.2, { size: 4, colour: redS }); camera(F1, 82, 633, 0.95)
F1.add(seaTop(734, 4), { size: 6.4, colour: sea, follow: 2, under: '#17394a' })
const d1 = dolphin(F1, 52, 722, 1, false, 14) + dolphin(F1, 340, 722, 1, true, 14)
navArt(F1, 'Today', 768)
const lay1 = F1.lay()
E1 = clipE('c1', edge, 78) + P('M0 0H390V844H0Z', '#ddd2bf') + P(rect(0, 82, 390, 201), MORTAR) + mortarMarks(170, 84, 220, 196, 8) + mortarMarks(0, 84, 80, 196, 9) +
  S('M190 84H390M190 98H390M190 266H390M190 282H390', SINO, 1) + drawn('pull', 38, 162, 1.0, 0.9) + drawn('push', 188, 116, 1.48, 1.5) + drawn('sit', 344, 262 - 125, 1.25, 1.4, true) + S(d(curve([[196, 255], [280, 260], [340, 254], [390, 258]], false, 5), false), SINO, 1.1) + S(d(dolphinShape(290, 140, 0.72, true, -10).body), SINO, 1.2) +
  w1 + b1 + P(panel(18, 588, 354, 88, 7, 0.5, 4), '#8c5a26') + lay1 + eye(m, 1) + navPieces('Today', 768) + loose(203, 205, 42, 50, 9, 6, ['#1d3646', '#cf8f5d', '#efe8da', '#213d4e']) + loose(196, 466, 34, 26, 5, 3, ['#235d77', '#efe8da']) + d1 +
  slab(136, 610, 220, 44, 3, '#f3e3bd', '#8c5a26', 1.2) + slab(246, 366, 124, 46, 5, '#f7f2e8', INK, 1.6)
const s1 = art(E1) +
  at(20, 14, 260, 0, 'h1', 'Wednesday 23 December', 'h1') + at(20, 45, 350, 0, 'sub', 'Gaining: 58.0 kg now, 64 kg goal', 'p') + at(290, 16, 80, 0, 'word r', 'Evexia') +
  at(12, 288, 90, 0, 'day', 'Tue, missed') + at(120, 288, 150, 0, 'day on c', 'Wed, today') + at(296, 288, 82, 0, 'day r', 'Thu, rest') +
  at(20, 324, 350, 0, 'h2', 'Push day at home, 25 min', 'h2') + at(20, 354, 204, 0, '', moves()) + at(246, 366, 124, 46, 'btn', 'Mark as done', 'button') +
  at(20, 438, 350, 0, 'row', '<span>Eaten, about</span><span><b>1,240</b> of 2,550 kcal</span>') + at(20, 508, 350, 0, 'row', '<span>Protein, about</span><span><b>52</b> of 95 g</span>') +
  at(20, 590, 350, 84, 'btn big', '<span style="position:absolute;left:116px;width:220px;top:25px">Take a food photo</span>', 'button') + at(115, 684, 160, 44, 'link', 'Type it instead', 'button') + navText('Today', 768)

// ---------------------------------------------------------------- foods
const ground = (F, p, o, w = 1.4) => { F.line(p, w, { size: 2.6, colour: o }); }
const rice = (F, x, y, r, st) => { const s = rough(ellipse(x, y, r, r * 0.84, 40), r * 0.05, 21, 4); F.add(s, { size: st, under: '#a39b86', edge: '#8d8570', edgeW: 2.2, colour: ({ gy, d, rr }) => (gy < -0.3 && d < r * 0.4 ? pick(['#d9d3c2', '#cbc4b1'], rr) : pick(['#f7f3e8', '#fdfaf2', '#efe9da', '#f7f3e8'], rr)) }) }
const egg = (F, x, y, r, st) => { const s = rough(ellipse(x, y, r, r * 0.86, 40), r * 0.09, 33, 6); F.add(s, { size: st, colour: pal('#fbf7ea', '#f3edda', '#fdfaf0'), under: '#d9cba8', edge: '#a9762c', edgeW: 2.2 }); F.add(ellipse(x + r * 0.08, y - r * 0.03, r * 0.46, r * 0.44), { size: st, under: '#a86d14', colour: ({ gx, gy, rr }) => (gx + gy > 0.7 ? pick(['#f7d680', '#f3c95f'], rr) : pick(['#e6a52e', '#dc9722', '#eeb343'], rr)) }) }
const stew = (F, x, y, r, st) => { const s = rough(ellipse(x, y, r, r * 0.74, 40), r * 0.05, 9, 6); F.add(s, { size: st, colour: pal('#6a2f1b', '#5c2715', '#783823'), under: '#2d130b', edge: '#2d130b', edgeW: 2.2 }); [[-0.42, -0.2, -14], [0.4, -0.18, 22], [0.02, 0.3, 4]].forEach(([a, b, t]) => { const c = move(curve([[-16, -4], [-8, -12], [6, -12], [16, -5], [15, 6], [4, 12], [-10, 11], [-17, 4]], true, 5), x + a * r, y + b * r, r / 44, false, t); if (r > 30) F.line(c, 1.2, { size: 2.4, colour: dark }); F.add(c, { size: st, under: '#6a3218', colour: ({ gy, d, rr }) => (gy > 0.2 && d < r * 0.16 ? pick(['#dd9a5b', '#cf8a4b'], rr) : pick(['#a9582f', '#b8683b', '#994c27'], rr)) }) }); F.add(move(curve([[-12, 0], [-2, -5], [12, 0], [-2, 5]], true, 5), x + r * 0.5, y + r * 0.42, r / 40, false, -28), { size: st, colour: green, under: '#2c4430' }) }
// ---------------------------------------------------------------- Check your meal: the unswept floor
const F2 = new Floor(0, 0, 390, 844, 9)
pale(F2, 0, 0, 390, 844)
F2.add(rect(0, 58, 390, 258), { size: 6, colour: pal('#d8c9a9', '#dfd1b4', '#cfbf9c', '#e4d8be'), follow: 0 })
knot(F2, 0, 390, 304, 13)
const scraps = []
const scrap = (p, colour, st = 2.8) => { F2.line(p.map(([x, y]) => [x + 3, y + 4]), 2, { size: 3, colour: pal('#a08c67', '#ab9772') }); scraps.push([p, colour, st]) }
scrap(brush([[24, 92], [40, 84], [58, 80]], [2, 5, 3]), pal('#7a4b2b', '#8a5833')) // olive twig
scrap(ellipse(54, 94, 7, 5.5, 20), green); scrap(ellipse(34, 104, 6.5, 5, 20), green)
scrap(brush([[330, 82], [350, 94], [372, 110]], [2.6, 3, 3]), foamC) // fish bone
for (const t of [0.2, 0.42, 0.64, 0.84]) { const c = mix([330, 82], [372, 110], t); scrap(brush([[c[0] + 6, c[1] - 9], c, [c[0] - 7, c[1] + 7]], [2.6, 2.8, 2.6]), foamC, 2.5) }
scrap(curve([[368, 104], [378, 108], [382, 118], [372, 118]], true, 5), foamC)
scrap(curve([[22, 262], [34, 250], [50, 258], [46, 266], [40, 262], [36, 270], [28, 266]], true, 5), pal('#f4ecdb', '#e8dfca')) // egg shell
scrap(curve([[340, 262], [350, 246], [368, 250], [372, 266], [360, 280], [346, 276]], true, 5), redS) // half a pomegranate
scrap(brush([[20, 178], [30, 170], [44, 172]], [2, 4, 2]), pal('#a5452b', '#93391f')) // claw
scraps.forEach(([p, colour, size]) => F2.add(p, { size, colour, under: colour({ rr: () => 0.99 }) }))
F2.add(ellipse(200, 187, 112, 112, 80), { size: 4, colour: pal('#93805c', '#9f8c67', '#87754f') })
F2.add(ellipse(195, 180, 112, 112, 80), { size: 3.6, colour: foamC }); F2.add(ellipse(195, 180, 108, 108, 80), { size: 3.4, colour: blue })
for (let i = 0; i < 24; i++) F2.add(waveShape(-13, 0, 25, 17).map((p) => { const q = rot([p[0], p[1] - 104], i * 15); return [195 + q[0], 180 + q[1]] }), { size: 2.7, colour: foamC })
F2.add(ellipse(195, 180, 86, 86, 80), { size: 3.2, colour: gold }); F2.add(ellipse(195, 180, 82, 82, 80), { size: 4, colour: pal('#e9e6da', '#dfdccf', '#f0ede2') })
rice(F2, 163, 158, 39, 3.2); egg(F2, 231, 150, 29, 3.2); stew(F2, 204, 210, 43, 3.1)
F2.add(panel(8, 420, 374, 100, 5, 0.6, 7), { size: 7, colour: pal('#eecb82', '#f0d190', '#ebc577', '#f3d89d'), follow: 1 }); F2.line(panel(8, 420, 374, 100, 5, 0.6, 7), 1.7, { size: 3.4, colour: redS })
rice(F2, 44, 372, 21, 2.7); stew(F2, 45, 460, 24, 2.7); egg(F2, 44, 554, 20, 2.7)
F2.add(seaTop(604, 6), { size: 6.4, colour: sea, follow: 2, under: '#17394a' })
F2.add(panel(20, 704, 206, 58, 6, 0.5, 4), { size: 5.4, colour: gold, follow: 2, under: '#8c5a26' })
const d2 = dolphin(F2, 58, 796, 0.86, false, -8) + dolphin(F2, 334, 796, 0.86, true, -8)
const s2 = art(P('M0 0H390V844H0Z', '#ddd2bf') + P(rect(0, 58, 390, 262), '#b6a57f') + P(panel(7, 419, 376, 102, 5, 0.6, 7), '#cfa75c') + P(panel(18, 702, 210, 62, 7, 0.5, 4), '#8c5a26') + F2.lay() + d2 +
  P(ellipse(231, 146, 0, 0, 4), 'none') + slab(290, 348, 80, 44, 3, '#fbf8f1', INK, 1.6) + slab(290, 432, 80, 44, 4, '#fbf8f1', '#8a2d15', 2.6) + slab(290, 532, 80, 44, 6, '#fbf8f1', INK, 1.6) + slab(58, 714, 130, 38, 3, '#f3e3bd', '#8c5a26', 1.2) + slab(238, 704, 132, 58, 8, '#15394a', '#efe8da', 2) + slab(76, 780, 238, 32, 9, '#17394a', '#17394a', 1)) +
  at(8, 7, 44, 44, '', `<svg width="44" height="44">${[[27, 9], [22.5, 14], [18, 19], [22.5, 24.5], [27, 30]].map(([x, y], i) => P(rough(rect(x - 2.5, y - 2.5, 5, 5).map((p) => rot(p, 45, [x, y])), 0.4, i, 1), INK)).join('')}</svg>`, 'button', 'aria-label="Back"') + at(52, 14, 300, 0, 'h1', 'Check your meal', 'h1') +
  [[340, 'White rice, cooked', '240 to 280 kcal', 'USDA', 200], [426, 'Chicken adobo', '270 to 390 kcal', 'Our recipe, estimated', 150, 1], [524, 'Egg, fried', '80 to 100 kcal', 'USDA', 46]].map(([y, n, k, src, g, q]) => at(82, y, 206, 0, 'food', `<h3>${n}</h3><p>${k}</p>${q ? '<p class="q">Not sure, please check</p>' : ''}<p>Source: ${src}</p>`) + at(290, y + (q ? 6 : 8), 80, 44, 'gr', `<input aria-label="${n}, grams" value="${g}"><span>g</span>`, 'label')).join('') +
  at(20, 622, 350, 0, 'tot', '<div class="row"><span>Total</span><b>590 to 770 kcal</b></div><div class="row"><span>Protein</span><b>36 to 46 g</b></div>') +
  at(20, 704, 206, 58, 'btn', 'Save meal', 'button') + at(238, 704, 132, 58, 'btn lt', 'Add a food', 'button') + at(70, 786, 250, 0, 'note c', 'Estimate only, not medical advice.', 'p')

// ---------------------------------------------------------------- Calendar
const X = [25, 76, 152, 226, 275, 321, 365], e3 = 153
const F3 = new Floor(0, 0, 390, 844, 13)
pale(F3, 0, 0, 390, 844)
const l3 = (x, y) => (x < e3 + ragged[Math.floor(y / 5) % 60] * 0.7 ? 1 : 0), k3 = (x, y) => (l3(x, y) ? (x > 52 && x < 101 ? 0.36 + 0.2 * Math.sin(x * 0.2 + y * 0.1) : 1) : 0)
F3.add(rect(0, 54, 390, 154), { size: 5, colour: night, keep: k3, follow: 2 }); F3.add(rect(0, 186, 390, 12), { size: 4, colour: pal('#8a6a45', '#9b7a52', '#7a5c3b'), keep: k3, follow: 1 })
knot(F3, 0, 390, 54, 10, k3, 'c3'); knot(F3, 0, 390, 198, 10, k3, 'c3')
const g3 = 190
const e31 = person(F3, 'squat', 23, g3 - 90, 0.9, { st: 2.3, w: 2, keep: k3, bun: true, clip: 'c3' }), e32 = person(F3, 'pull', 75, g3 - 98, 0.98, { st: 2.3, w: 2, keep: k3, clip: 'none' }); person(F3, 'push', 149, g3 - 90, 0.9, { st: 2.3, w: 2, keep: k3, clip: 'c3' })
let cells = '', under = ''
for (let n = 1; n <= 31; n++) {
  const x = 39 + (n % 7) * 52, y = 326 + Math.floor(n / 7) * 45, k = dayState(n), my = y + 25
  if (n === 23) { F3.add(panel(x - 25, y - 3, 50, 43, 5, 0.4, 3), { size: 5, colour: pal('#eecb82', '#f0d190', '#ebc577'), follow: 2 }); F3.line(panel(x - 25, y - 3, 50, 43, 5, 0.4, 3), 1.5, { size: 3, colour: redS }); under += P(panel(x - 26, y - 4, 52, 45, 5, 0.4, 3), '#a8823f') }
  if (k === 'rest') { cells += P(brush([[x - 13, my + 9], [x, my + 7], [x + 13, my + 1]], [2, 2.2, 1.2], { amp: 0.2, seed: n }), '#3d5a40') + [[-5, 2, -42], [3, 0, -52], [5, 9, 16]].map(([a, b, t], i) => cutBit(move([[-6.5, 0], [0, -3.6], [7, 0], [0, 3.6]], x + a, my + b + 1, 0.85, false, t), i % 2 ? '#5d7f58' : '#4c6b4a')).join('') }
  else {
    under += P(panel(x - 15.5, my - 1, 31, 12, 1.5, 0.4, n), MORTAR)
    const rr = rng(n + 40)
    for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
      const cx = x - 12.5 + i * 5, cy = my + 2.5 + r * 5
      const st = rect(cx - 2.1, cy - 2.1, 4.2, 4.2).map((p) => rot(p, rr(-7, 7), [cx, cy])).map((p) => [p[0] + rr(-0.25, 0.25), p[1] + rr(-0.25, 0.25)])
      const on = k === 'done' || (k === 'today' && i < 3) || (k === 'missed' && rr() < 0.3)
      cells += on ? P(st, k === 'missed' ? '#8fa3a6' : pick(['#235d77', '#1d4f67', '#2d6d86', '#1a455b'], rr)) : k === 'missed' ? '' : ''
    }
    cells += S(panel(x - 15.5, my - 1, 31, 12, 1.5, 0.4, n), k === 'next' || k === 'today' ? SINO : k === 'missed' ? '#7d725e' : '#1a3f52', k === 'next' || k === 'today' ? 1.4 : 0.9, '', true)
  }
}
F3.add(seaTop(570, 9), { size: 6.4, colour: sea, follow: 2, under: '#17394a' }); F3.add(panel(246, 654, 124, 48, 5, 0.4, 4), { size: 5, colour: gold, follow: 2, under: '#8c5a26' }); navArt(F3, 'Calendar', 768)
const d3 = dolphin(F3, 336, 612, 0.9, true, -10)
const s3 = art(clipE('c3', e3, 50, 0.7) + P('M0 0H390V844H0Z', '#ddd2bf') + P(rect(0, 52, 390, 158), MORTAR) + mortarMarks(150, 54, 240, 154, 4) + mortarMarks(50, 54, 52, 154, 5) + S('M150 54H390M150 66H390M150 197H390M150 209H390M150 188H390', SINO, 1) + drawn('pull', 75, g3 - 98, 0.98, 0.8) +
  drawn('push', 149, g3 - 90, 0.9, 1.2) + [['sit', 0.84, true], ['lunge', 0.86], ['walk', 0.95, true], ['lean', 0.68]].map(([n, s, b], i) => drawn(n, X[i + 3] - (i === 3 ? -1 : 2), g3 - 99 * s, s, 1.2, b)).join('') + P(panel(244, 652, 128, 52, 6, 0.4, 4), '#8c5a26') + under + F3.lay() + eye(e31) + cells + navPieces('Calendar', 768) + loose(158, 150, 30, 34, 6, 6, ['#1d3646', '#cf8f5d', '#efe8da']) + d3 + slab(254, 661, 108, 34, 3, '#f3e3bd', '#8c5a26', 1.2)) +
  at(20, 14, 350, 0, 'h1', '21 to 27 December', 'h1') +
  [['Mon', 'Done'], ['Tue', 'Missed'], ['Wed', 'Today'], ['Thu', 'Rest'], ['Fri', 'Legs'], ['Sat', 'Walk'], ['Sun', 'Rest']].map(([a, b], i) => at(X[i] - 30, 213, 60, 0, 'dl c' + (i === 2 ? ' on' : ''), `<b>${a}</b><br>${b}`)).join('') +
  at(20, 262, 300, 0, 'h2', 'December 2026', 'h2') + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((q, i) => at(14 + i * 52, 295, 50, 0, 'wd c', q)).join('') +
  Array.from({ length: 31 }, (_, i) => i + 1).map((n) => { const k = dayState(n); return at(14 + (n % 7) * 52, 326 + Math.floor(n / 7) * 45, 50, 42, 'cell' + (n === 23 ? ' sel' : ''), n, 'button', `aria-label="${n} December, ${k === 'next' ? 'upcoming' : k}"`) }).join('') +
  at(20, 592, 290, 0, 'h2 lt', 'Wednesday 23 December', 'h2') + at(20, 618, 290, 0, 'lt', 'Push day at home, 25 min', 'p') + at(20, 650, 204, 0, 'lt', moves()) + at(246, 654, 124, 48, 'btn', 'Mark as done', 'button') + navText('Calendar', 768)

page('greek-2-mosaic.html', 'Greek 2, Mosaic', `
body{font-family:"Alegreya Sans",Candara,Commissioner,sans-serif;color:${INK};font-variant-numeric:lining-nums;font-size:16px}
.h1{font-size:25px;font-weight:700;line-height:1.2;white-space:nowrap}.h2{font-size:20px;font-weight:700;line-height:1.3}.word{font-size:20px;font-weight:700;color:#8a2d15}
.day{font-size:15px;font-weight:600;white-space:nowrap}.on{font-weight:800}.moves li{height:24px}.moves b{font-weight:700}.row b{font-size:23px}
.btn{font-weight:700;font-size:16px}.btn.big{font-size:24px}.lt,.btn.lt{color:#f7f1e4}.link{font-size:16px;font-weight:700;text-decoration:underline;text-underline-offset:4px}
.nav{color:#f7f1e4;text-decoration:none;text-align:center;font-size:15px;font-weight:700;padding-top:36px}.nav.on{color:${INK}}
.food h3{font-size:18px;font-weight:700;line-height:20px}.food p{font-size:15.5px;line-height:19px;white-space:nowrap}.food .q{font-weight:700;color:#7a2410}.gr{display:flex;align-items:center;justify-content:center;gap:4px;font-size:18px}.gr input{width:36px;font-weight:700;text-align:right}
.tot{color:#f7f1e4}.tot .row{height:36px;font-size:17px;font-weight:600}.tot b{font-size:27px}.tot .row+.row b{font-size:20px}.note{font-size:15px;font-weight:600;color:#f7f1e4}
.dl{font-size:14.5px;line-height:18px;font-weight:500}.wd{font-size:15px;font-weight:600}.cell{font-size:17px;font-weight:600;line-height:20px;padding-bottom:20px}.sel{font-weight:800}`,
  [['today', s1], ['food-check', s2], ['calendar', s3]], { wall: '#8b8371' })
