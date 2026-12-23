// Direction 1: a black-figure jar. The screen is the jar; its painted bands are the meters.
import { G, P, S, at, art, brush, curve, d, dayState, ellipse, mix, moves, move, page, panel, rng, rot, rough, r1 } from './lib.mjs'
import { VASE, vaseFigure } from './black-figure.mjs'
const { glaze, clay, cream, red, wash } = VASE
const BONE = '#ecdfc6'
const sketch = { glaze: '#d87c46', clay: '#5b2512', cream: '#d87c46', red: '#d87c46', wash: clay }
const RED2 = '#7a2116'

const texture = (seed, x0, y0, w, h) => {
  const rr = rng(seed)
  let wheel = '', pit = '', pale = ''
  for (let i = 0; i < h / 7; i++) { const y = y0 + rr(0, h), x = x0 + rr(-60, w * 0.8), l = rr(60, 260); wheel += `M${r1(x)} ${r1(y)}q${r1(l / 2)} ${r1(rr(2, 5))} ${r1(l)} ${r1(rr(-1, 1))}` }
  for (let i = 0; i < (w * h) / 900; i++) { const x = x0 + rr(0, w), y = y0 + rr(0, h), r = rr(0.3, 1.1); const q = `M${r1(x)} ${r1(y)}l${r1(r * 1.7)} ${r1(-r)} ${r1(r)} ${r1(r * 1.6)}Z`; i % 3 ? (pit += q) : (pale += q) }
  return S(wheel, '#a64c22', 0.9, 'opacity=".3"') + P(pit, '#7e3515', 'opacity=".5"') + P(pale, '#f0b07e', 'opacity=".6"')
}
/** Black gloss: uneven edge, thin reddish places where the brush ran dry. */
const gloss = (pts, seed, amp = 1.2) => {
  const rr = rng(seed)
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  let thin = ''
  const id = 'g' + seed
  for (let i = 0; i < Math.max(4, ((x1 - x0) * (y1 - y0)) / 2600); i++) { const x = rr(x0, x1), y = rr(y0, y1), l = rr(24, 110); thin += P(brush([[x, y], [x + l / 2, y + rr(-2, 2)], [x + l, y]], [0.3, rr(1, 3.4), 0.3]), i % 3 ? '#3a241a' : '#4d2a1b', 'opacity=".75"') }
  const e = rough(pts, amp, seed, 5)
  return `<clipPath id="${id}"><path d="${d(e)}"/></clipPath>` + P(e, glaze) + G(thin, `clip-path="url(#${id})"`)
}
const box = (x, y, w, h, sag = 0, n = 24) => [...Array.from({ length: n + 1 }, (_, i) => [x + (w * i) / n, y + sag * 4 * (i / n) * (1 - i / n)]), ...Array.from({ length: n + 1 }, (_, i) => [x + w - (w * i) / n, y + h + sag * 4 * (i / n) * (1 - i / n)])]
const arc = (y, sag = 9) => (x) => y + sag * 4 * (x / 390) * (1 - x / 390)
const band = (y, h, seed, sag = 9, x = -4, w = 398) => P(rough(box(x, y, w, h, sag), 0.5, seed, 4), glaze)
const line = (y, h, sag = 9, x0 = -4, x1 = 394, col = glaze, s = 1) => P(brush(Array.from({ length: 14 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / 13; return [x, arc(y, sag)(x)] }), [h, h * 0.8, h * 1.15, h * 0.9, h], { amp: 0.25, seed: s }), col)

const DOLPHIN = [[-15, 1], [-10, -5], [-3, -8], [1, -8], [4, -12], [6, -7], [11, -3.5], [14, 2], [17, 1], [18.5, -3], [20, 2.5], [18, 8], [15.5, 5.5], [12, 5], [6, 1.5], [0, 0.6], [-4, 2], [-5, 6], [-8.5, 3], [-12, 3]]
const dolphin = (x, y, s, on, seed, deg = 0) => {
  const f = (pts) => move(pts, x, y, s, true, deg)
  const c = curve(DOLPHIN, true, 5)
  return on
    ? P(rough(f(c), 0.2, seed), glaze) + P(f(brush([[-14, 1.6], [-6, 0], [2, -2], [11, 2.5]], [0.3, 1.5, 1.5, 0.3])), red) + P(f(brush([[-14, 0.7], [-6, -1.2], [2, -3.2], [11, 1.5]], [0.2, 0.8, 0.8, 0.2])), clay) + P(f(ellipse(-9.5, -2.4, 0.95, 0.95, 10)), clay)
    : P(rough(f(c), 0.2, seed), '#d98350', `stroke="#5b2512" stroke-width="1.15" stroke-linejoin="round"`) + P(f(ellipse(-9.5, -2.4, 0.6, 0.6, 8)), '#5b2512')
}
const leafShape = [[0, 0], [-4.5, -2], [-6.5, -6.5], [-4, -8.5], [-1.5, -7.5], [0, -12.5], [1.5, -7.5], [4, -8.5], [6.5, -6.5], [4.5, -2]]
const ivy = (x, y, s, deg, col, stroke = '', seed = 1) => P(rough(move(curve(leafShape, true, 4), x, y, s, false, deg), 0.2, seed), col, stroke)
const vineMeter = (x0, x1, y, share) => {
  const n = 17, w = (x1 - x0) / n
  let o = ''
  const wavy = Array.from({ length: n * 2 + 1 }, (_, i) => [x0 + (i * w) / 2, y + (i % 2 ? (i % 4 === 1 ? -3 : 3) : 0)])
  const cutAt = x0 + (x1 - x0) * share
  o += S(d(curve(wavy, false, 4), false), '#5b2512', 1.1) + P(brush(wavy.filter((p) => p[0] <= cutAt), [2, 2.2, 1.8, 2, 1]), glaze)
  for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * w, up = i % 2 === 0, on = x < cutAt - 2; o += ivy(x, y + (up ? -2.5 : 2.5), 0.86, up ? 14 : 194, on ? (i % 4 === 1 ? RED2 : glaze) : '#d98350', on ? '' : 'stroke="#5b2512" stroke-width="1.1"', i + 3) }
  return o
}
const camera = (x, y, s) => {
  const f = (p) => move(p, x, y, s)
  return P(rough(f(curve([[-28, -13], [-15, -15], [-11, -21], [8, -22], [12, -15], [28, -13], [30, 4], [28, 20], [0, 22], [-28, 20], [-30, 4]], true, 5)), 0.4, 3), clay) +
    P(rough(f(ellipse(0, 3, 15.5, 15.5)), 0.4, 5), glaze) + P(f(ellipse(0, 3, 13, 13)), cream) + P(rough(f(ellipse(0, 3, 9.5, 9.5)), 0.2, 6), red) + P(f(ellipse(0, 3, 6.6, 6.6)), glaze) + P(f(ellipse(0, 3, 1.9, 1.9)), clay) +
    P(f(brush([[-19, -9.5], [0, -15], [19, -9.5]], [0.4, 1.8, 0.4])), glaze) + P(f(brush([[20, -8], [25, -8]], [2.5, 2], { straight: true })), glaze)
}
const CUP = [[-9.5, -6.5], [0, -7], [9.5, -6.5], [9, 0], [6.5, 5], [5.4, 8], [0, 8.4], [-5.4, 8], [-6.5, 5], [-9, 0]]
const EARS = (x, y, c, w = 1.7) => S(`M${x - 9} ${y - 4.6}l-5.5 -0.6l.8 3.4l4.8 .3M${x + 9} ${y - 4.6}l5.5 -0.6l-.8 3.4l-4.8 .3`, c, w)
const navIcon = {
  Today: (c) => S('M-13 5H13M-9 5A9 9 0 0 1 9 5M0 -8V-12M-9.5 -5L-12 -7.5M9.5 -5L12 -7.5M-9 10H9', c, 2.3),
  Calendar: (c) => P(move(curve(CUP, true, 4), 0, 0, 1.25), c) + EARS(0, 0.5, c, 2),
  Progress: (c) => S('M-9 11C-6 2 0 -4 10 -10', c, 2.3) + ivy(-5, 1, 1, -60, c) + ivy(1, -2, 1.05, 74, c, '', 2),
}
const nav = (on, y) => ['Today', 'Calendar', 'Progress'].map((n, i) => {
  const x = 78 + i * 117
  return at(x - 50, y, 100, 64, 'nav' + (n === on ? ' on' : ''), `<svg width="100" height="38" viewBox="-50 -19 100 38">${navIcon[n](n === on ? glaze : '#f0b98c')}</svg><span>${n}</span>`, 'a', 'href="#"')
}).join('')
const navPatch = (on, y) => { const x = 78 + ['Today', 'Calendar', 'Progress'].indexOf(on) * 117; return P(panel(x - 50, y, 100, 65, 10, 0.9, x), clay) + inner(x - 45, y + 5, 90, 55, glaze) }
/** Slip-painted patch behind light buttons and fields. */
const slip = (x, y, w, h, seed, stroke = glaze, sw = 1.8, fill = cream) => P(panel(x, y, w, h, 9, 0.9, seed), fill, stroke ? `stroke="${stroke}" stroke-width="${sw}"` : '')
const inner = (x, y, w, h, col, seed = 2) => S(panel(x, y, w, h, 6, 0.4, seed), col, 1.2, '', true)

const chips = (x0, y0, w, h, n, seed, col) => { const rr = rng(seed); let o = ''; for (let i = 0; i < n; i++) o += P(rough(ellipse(x0 + rr(0, w), y0 + rr(0, h), rr(1, 6), rr(0.8, 4), 8), 1.3, seed + i, 1), col); return o }
/** Figures on a band. Glaze reaches the edge; after it only the first sketch is there. */
const frieze = (id, items, edge, ground, extraPaint = '', extraSketch = '') => {
  const draw = (c) => items.map((i) => G(vaseFigure(i.p, { hair: i.hair, c, seed: 5, line: 1 / Math.min(1, i.s) }), `transform="translate(${i.x},${r1(ground(i.x) - 100.5 * i.s)}) scale(${i.s})"`)).join('')
  const rr = rng(8)
  const e = [[-10, 0]]
  for (let y = 0; y < 330; y += 7) e.push([edge + rr(-6, 7), y])
  e.push([-10, 330])
  return G(draw(sketch) + extraSketch) + `<clipPath id="${id}"><path d="${d(e)}"/></clipPath>` + G(draw(VASE) + extraPaint, `clip-path="url(#${id})"`)
}
const bird = (x, y, s, on, seed) => { // small swallow as filling ornament
  const b = curve([[-14, 2], [-6, -1], [-9, -10], [-16, -16], [-3, -12], [4, -3], [10, -4], [15, -1], [10, 2], [4, 5], [-4, 6], [-16, 12], [-12, 5]], true, 4)
  return P(rough(move(b, x, y, s), 0.2, seed), on ? glaze : '#d98350', on ? '' : 'stroke="#5b2512" stroke-width="1.1"') + (on ? P(move(brush([[-9, -11], [-3, -4], [3, 0]], [0.2, 1, 0.2]), x, y, s), clay) : '')
}

// ---------------------------------------------------------------- Today: the whole jar
const jar = (() => {
  const L = [[118, 78], [122, 88], [130, 96], [131, 112], [122, 124], [84, 134], [40, 146], [8, 166], [-14, 200], [-24, 300], [-24, 560], [-12, 700], [12, 770], [36, 850]]
  const right = L.map(([x, y]) => [390 - x, y]).reverse()
  return [...curve(L, false, 8), ...curve(right, false, 8)]
})()
const tongues = (() => { let o = ''; for (let i = 0; i < 33; i++) { const t = (i + 0.5) / 33, x = 62 + t * 266, dx = (x - 195) * 0.12, y = 129 + Math.abs(x - 195) * 0.07; o += P(brush([[x, y], [x + dx * 0.5, y + 9], [x + dx, y + 17]], [2, 6, 2.5], { amp: 0.2, seed: i }), i % 2 ? red : glaze) } return o })()
const rays = (y, h, n, x0, x1) => { let o = ''; for (let i = 0; i < n; i++) { const x = x0 + ((x1 - x0) * (i + 0.5)) / n, w = (x1 - x0) / n; const g = arc(y, 9)(x); o += P(rough([[x - w * 0.44, g + h], [x - w * 0.12, g + h * 0.4], [x + (195 - x) * 0.02, g], [x + w * 0.12, g + h * 0.4], [x + w * 0.44, g + h]], 0.4, i + 2, 1), glaze) } return o }
const handleJ = (f) => { const m = (p) => p.map(([x, y]) => [f > 0 ? 390 - x : x, y]); return P(brush(m([[121, 90], [84, 86], [48, 98], [34, 122], [42, 148]]), [13, 11, 10, 11, 15], { amp: 0.4, seed: 4 }), glaze) + P(brush(m([[112, 88], [82, 88.5], [52, 100], [40, 120]]), [0.3, 1.4, 1.4, 0.3]), wash) }
const g1 = arc(278, 7)
const fr1 = frieze('f1', [{ p: 'pull', x: 40, s: 1.02 }, { p: 'push', x: 190, s: 1.5 }, { p: 'sit', x: 336, s: 1.25, hair: 'bun' }], 198, g1, bird(140, 196, 0.95, true, 3), bird(306, 186, 0.72, false, 4))
const missed1 = P(rough(box(-20, 160, 100, 130, 0), 3, 5, 2), clay, 'opacity=".64"') + chips(2, 165, 78, 108, 34, 9, '#d2703a')
let dol = ''
for (let i = 0; i < 11; i++) dol += dolphin(36 + i * 32, 494 + (i % 2 ? 1.5 : -1.5), 0.8, i < 5, i + 3, i % 2 ? 5 : -7)
const s1 = art(
  P(`M0 0H390V844H0Z`, BONE) + chips(0, 0, 390, 840, 50, 3, '#e2d2b4') + handleJ(-1) + handleJ(1) +
  `<clipPath id="jar"><path d="${d(jar)}"/></clipPath>` + P(rough(jar, 0.6, 3), clay) +
  G(texture(4, 0, 70, 390, 780) + gloss(box(100, 74, 190, 24, 2), 21) + line(104, 2.2, 2, 120, 270) + tongues + line(151, 2.6, 8) + line(156, 1.2, 8) +
    fr1 + missed1 + band(280, 7, 11, 7) + line(293, 1.3, 7) +
    line(474, 1.8, 5) + dol + line(505, 4.5, 5) + line(512, 1.3, 5) +
    vineMeter(20, 370, 562, 52 / 95) +
    gloss(box(-10, 722, 410, 130, 9), 33) + rays(696, 30, 19, -8, 398), 'clip-path="url(#jar)"') +
  slip(246, 368, 124, 46, 5) +
  gloss(panel(19, 588, 352, 84, 12, 0.3, 4), 41, 1) + inner(25, 594, 340, 72, clay) + camera(78, 630, 0.92) +
  navPatch('Today', 754)) +
  at(20, 12, 260, 0, 'h1', 'Wednesday 23 December', 'h1') + at(20, 41, 350, 0, 'sub', 'Gaining: 58.0 kg now, 64 kg goal', 'p') + at(290, 14, 80, 0, 'word r', 'Evexia') +
  at(16, 303, 90, 0, 'day', 'Tue, missed') + at(120, 305, 150, 0, 'day on c', 'Wed, today') + at(296, 303, 78, 0, 'day r', 'Thu, rest') +
  at(20, 332, 350, 0, 'h2', 'Push day at home, 25 min', 'h2') + at(20, 361, 204, 0, '', moves()) + at(246, 368, 124, 46, 'btn', 'Mark as done', 'button') +
  at(20, 443, 350, 0, 'row', '<span>Eaten, about</span><span><b>1,240</b> of 2,550 kcal</span>') + at(20, 520, 350, 0, 'row', '<span>Protein, about</span><span><b>52</b> of 95 g</span>') +
  at(19, 588, 352, 84, 'btn big', '<span style="padding-left:52px">Take a food photo</span>', 'button') + at(115, 674, 160, 44, 'link', 'Type it instead', 'button') + nav('Today', 754)

// ---------------------------------------------------------------- foods as a vase painter would do them
const rice = (x, y, r, seed) => { const rr = rng(seed); let o = P(rough(ellipse(x, y, r, r * 0.84, 40), r * 0.05, seed, 4), cream, `stroke="${glaze}" stroke-width="${Math.max(1, r * 0.045)}"`); for (let i = 0; i < r * 1.7; i++) { const a = rr(0, 6.28), q = Math.sqrt(rr()) * r * 0.8, px = x + q * Math.cos(a), py = y + q * 0.8 * Math.sin(a), t = rr(0, 3); o += P(brush([[px, py], [px + Math.cos(t) * r * 0.13, py + Math.sin(t) * r * 0.13]], [r * 0.02, r * 0.05], { straight: true }), i % 3 ? '#b98b62' : glaze) } return o }
const egg = (x, y, r, seed) => P(rough(ellipse(x, y, r, r * 0.86, 40), r * 0.1, seed, 6), cream, `stroke="${glaze}" stroke-width="${Math.max(1, r * 0.05)}"`) + P(rough(ellipse(x + r * 0.08, y - r * 0.03, r * 0.44, r * 0.42), r * 0.02, 4), clay, `stroke="${glaze}" stroke-width="${Math.max(0.9, r * 0.04)}"`) + P(brush([[x - r * 0.17, y - r * 0.1], [x - r * 0.05, y - r * 0.28], [x + r * 0.17, y - r * 0.3]], [0.3, r * 0.08, 0.3]), cream)
const adobo = (x, y, r, seed) => {
  let o = P(rough(ellipse(x, y, r, r * 0.74, 40), r * 0.05, seed, 6), red, `stroke="${glaze}" stroke-width="${Math.max(1, r * 0.04)}"`)
  ;[[-0.4, -0.2, -14], [0.4, -0.16, 22], [0.02, 0.3, 4]].forEach(([a, b, t], i) => { const c = move(curve([[-16, -4], [-8, -12], [6, -12], [16, -5], [15, 6], [4, 12], [-10, 11], [-17, 4]], true, 5), x + a * r, y + b * r, r / 42, false, t); o += P(rough(c, r * 0.02, i + 2), glaze, `stroke="${clay}" stroke-width="${r * 0.02}"`) + P(move(brush([[-10, -5], [0, -8], [10, -5]], [0.4, 2.2, 0.4]), x + a * r, y + b * r, r / 42, false, t), clay) + P(move(brush([[-9, 3], [1, 6], [10, 2]], [0.3, 1.4, 0.3]), x + a * r, y + b * r, r / 42, false, t), clay) })
  return o + P(move(curve([[-14, 0], [-6, -4], [4, -4.5], [14, 0], [4, 4], [-6, 4]], true, 5), x + r * 0.42, y + r * 0.45, r / 46, false, -28), clay) + P(move(brush([[-15, 0], [0, 0.4], [12, 0]], [1.6, 1, 0.3]), x + r * 0.42, y + r * 0.45, r / 46, false, -28), glaze) + [[-0.5, 0.3], [0.62, 0.12], [0.02, -0.12]].map(([a, b]) => P(ellipse(x + a * r, y + b * r, r * 0.045, r * 0.045, 10), cream)).join('')
}
// ---------------------------------------------------------------- Check your meal: a cup from above
const C = [195, 186]
const ringAt = (r, s, a = 0.8) => rough(ellipse(...C, r, r, 100), a, s, 9)
let wreath = ''
for (let i = 0; i < 38; i++) { const a = (i / 38) * 360; const f = (p) => p.map((q) => { const w = rot(q, a); return [w[0] + C[0], w[1] + C[1]] }); wreath += P(rough(f(curve([[0, -126], [5, -122], [11, -122.5], [6, -118], [0, -117.5]], true, 4)), 0.2, i), glaze) + P(rough(f(curve([[4, -114], [9, -112], [15, -114.5], [9, -108], [3, -108.5]], true, 4)), 0.2, i), i % 3 ? glaze : red) }
const handle2 = (f) => P(brush([[f * 118, -40], [f * 172, -58], [f * 206, -40], [f * 206, 30], [f * 172, 48], [f * 118, 34]].map(([x, y]) => [C[0] + x, C[1] + y]), [24, 17, 16, 16, 17, 24], { amp: 0.6, seed: 6 }), glaze) + P(brush([[f * 132, -47], [f * 172, -59], [f * 192, -48]].map(([x, y]) => [C[0] + x, C[1] + y]), [0.4, 2, 0.4]), clay)
const fieldText = (y, n, k, src, g, q) => at(82, y, 200, 0, 'food', `<h3>${n}</h3><p>${k}</p>${q ? '<p class="q">Not sure, please check</p>' : ''}<p class="src">Source: ${src}</p>`) + at(290, y + 5, 80, 44, 'gr', `<input aria-label="${n}, grams" value="${g}"><span>g</span>`, 'label')
const s2 = art(
  P('M0 0H390V844H0Z', clay) + texture(9, 0, 0, 390, 844) + P(rough(box(-4, -4, 398, 330, 0), 0.6, 2), BONE) + chips(0, 0, 390, 320, 26, 13, '#e2d2b4') +
  handle2(1) + handle2(-1) + P(ringAt(138, 2), glaze) + P(ringAt(130, 3), clay) + wreath + P(ringAt(103, 5), glaze) + P(ringAt(99, 6, 0.5), clay) + P(ringAt(95.5, 7, 0.5), 'none', `stroke="${glaze}" stroke-width="1.3"`) +
  rice(156, 160, 43, 21) + egg(234, 148, 31, 33) + adobo(204, 220, 47, 9) +
  line(330, 5, 0, -4, 394, glaze, 4) + line(337, 1.4, 0) + Array.from({ length: 24 }, (_, i) => P(brush([[i * 17 + 1, 344], [i * 17 + 8, 341.5], [i * 17 + 12, 346], [i * 17 + 7, 348.5], [i * 17 + 18, 349]], [1.8, 2.6, 2.4, 1.6, 1.6], { seed: i }), glaze)).join('') + line(353, 1.4, 0) +
  slip(10, 432, 370, 92, 7, red, 1.6, '#f0d6b0') +
  rice(48, 390, 21, 21) + adobo(49, 470, 24, 9) + egg(48, 558, 20, 33) +
  slip(290, 368, 80, 44, 3) + slip(290, 445, 80, 44, 4, RED2, 2.6) + slip(290, 536, 80, 44, 6) +
  gloss(box(-10, 610, 410, 250, 5), 35, 1.5) + line(601, 1.6, 5) +
  slip(20, 706, 206, 58, 8, '', 0, clay) + inner(25, 711, 196, 48, glaze) + S(panel(238, 706, 132, 58, 9, 0.8, 5), clay, 1.8, '', true)) +
  at(8, 4, 44, 44, '', `<svg width="44" height="44">${P(brush([[27, 11], [20, 17], [15, 22], [21, 28], [28, 33]], [1.5, 3.6, 4, 3.6, 1.5]), glaze)}</svg>`, 'button', 'aria-label="Back"') + at(52, 10, 300, 0, 'h1', 'Check your meal', 'h1') +
  fieldText(360, 'White rice, cooked', '240 to 280 kcal', 'USDA', 200) + fieldText(437, 'Chicken adobo', '270 to 390 kcal', 'Our recipe, estimated', 150, 1) + fieldText(531, 'Egg, fried', '80 to 100 kcal', 'USDA', 46) +
  at(20, 624, 350, 0, 'tot', '<div class="row"><span>Total</span><b>590 to 770 kcal</b></div><div class="row"><span>Protein</span><b>36 to 46 g</b></div>') +
  at(20, 706, 206, 58, 'btn', 'Save meal', 'button') + at(238, 706, 132, 58, 'btn lt', 'Add a food', 'button') + at(20, 790, 350, 0, 'note c', 'Estimate only, not medical advice.', 'p')

// ---------------------------------------------------------------- Calendar: a week frieze and a shelf of cups
const cupMark = (x, y, st, n) => {
  const c = rough(move(curve(CUP, true, 4), x, y), 0.3, n)
  if (st === 'rest') return S(`M${x - 12} ${y + 4}q12 2 24 -5`, glaze, 1.3) + ivy(x - 3, y + 3.5, 0.72, -34, glaze, '', n) + ivy(x + 3, y + 2, 0.72, 40, glaze, '', n + 1)
  if (st === 'done') return EARS(x, y, glaze) + P(c, glaze) + P(brush([[x - 7, y - 2.5], [x, y - 1.5], [x + 7, y - 2.5]], [0.4, 1.2, 0.4]), clay)
  if (st === 'missed') return EARS(x, y, '#8f431f', 1.2) + P(c, '#b9602f') + P(rough([[x + 1, y - 7], [x + 4, y - 2], [x + 2, y + 1], [x + 7, y + 1], [x + 12, y - 7]], 0.6, n, 1), clay) + S(`M${x + 1} ${y - 6}l3 4l-2 3l5 0`, '#5b2512', 1)
  if (st === 'today') return EARS(x, y, glaze) + P(c, cream, `stroke="${glaze}" stroke-width="1.3"`) + P(move([[-9.5, -6.5], [1, -6.8], [-1, -2], [1.5, 1.5], [-0.5, 8], [-5.4, 8], [-6.5, 5], [-9, 0]], x, y), glaze)
  return EARS(x, y, '#5b2512', 1.1) + P(c, '#d98350', 'stroke="#5b2512" stroke-width="1.2"')
}
const X = [27, 77, 153, 226, 274, 321, 365]
const g3 = arc(196, 0)
const fr3 = frieze('f3', [{ p: 'squat', x: 24, s: 0.9, hair: 'bun' }, { p: 'pull', x: 76, s: 0.98 }, { p: 'push', x: 149, s: 0.92 }, { p: 'sit', x: 222, s: 0.84, hair: 'bun' }, { p: 'lunge', x: 277, s: 0.86 }, { p: 'walk', x: 321, s: 0.92, hair: 'bun' }, { p: 'lean', x: 366, s: 0.68 }], 154, g3, bird(140, 116, 0.7, true, 3), bird(230, 108, 0.62, false, 6))
let month = '', marks = ''
for (let n = 1; n <= 31; n++) { const x = 39 + (n % 7) * 52, y = 334 + Math.floor(n / 7) * 45, k = dayState(n); marks += (n === 23 ? slip(x - 26, y - 3, 52, 44, 9, glaze, 1.5) : '') + cupMark(x, y + 28, k, n + 2); month += at(x - 25, y - 1, 50, 42, 'cell' + (n === 23 ? ' sel' : ''), n, 'button', `aria-label="${n} December, ${k === 'next' ? 'upcoming' : k}"`) }
let run = ''
for (let i = 0; i < 25; i++) run += P(brush([[i * 16 - 2, 62], [i * 16 + 4, 58], [i * 16 + 10, 60], [i * 16 + 9, 65], [i * 16 + 5, 64]], [1, 2.6, 3, 2.4, 1], { seed: i + 1 }), glaze)
const s3 = art(
  P('M0 0H390V844H0Z', clay) + texture(17, 0, 0, 390, 844) + line(52, 3.4, 0) + run + line(71, 2, 0) + fr3 + P(rough(box(53, 74, 46, 122, 0), 2.5, 6, 2), clay, 'opacity=".62"') + chips(54, 78, 42, 112, 26, 4, clay) + band(197, 6, 6, 0) + line(208, 1.5, 0) +
  marks + gloss(box(-10, 580, 410, 280, 6), 37, 1.5) + line(571, 1.6, 6) + slip(246, 660, 124, 46, 5, '', 0, clay) + inner(251, 665, 114, 36, glaze) + navPatch('Calendar', 768)) +
  at(20, 13, 350, 0, 'h1', '21 to 27 December', 'h1') +
  [['Mon', 'Done'], ['Tue', 'Missed'], ['Wed', 'Today'], ['Thu', 'Rest'], ['Fri', 'Legs'], ['Sat', 'Walk'], ['Sun', 'Rest']].map(([a, b], i) => at(X[i] - 30, 213, 60, 0, 'dl c' + (i === 2 ? ' on' : ''), `<b>${a}</b><br>${b}`)).join('') +
  at(20, 266, 300, 0, 'h2', 'December 2026', 'h2') + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((q, i) => at(14 + i * 52, 302, 50, 0, 'wd c', q)).join('') + month +
  at(20, 600, 350, 0, 'h2 lt', 'Wednesday 23 December', 'h2') + at(20, 626, 350, 0, 'lt', 'Push day at home, 25 min', 'p') + at(20, 656, 204, 0, 'lt', moves()) + at(246, 660, 124, 46, 'btn', 'Mark as done', 'button') + nav('Calendar', 768)

page('greek-1-amphora.html', 'Greek 1, Amphora', `
body{font-variant-numeric:lining-nums;font-family:Alegreya,"Sitka Text",Constantia,Georgia,serif;color:${glaze}}
.h1,.h2,.word,.big,.food h3,.tot b,.row b{font-family:Alegreya,"Sitka Heading",Constantia,Georgia,serif;font-weight:700}
.h1{font-size:23px;line-height:1.25;white-space:nowrap;letter-spacing:-.2px}.h2{font-size:19px;line-height:1.3}.word{font-size:19px;color:${RED2}}.sub{font-size:15px}
.day{font-size:14px;white-space:nowrap}.on{font-weight:700}.moves li{height:24px;font-size:15px}
.row b{font-size:22px}.btn{font-weight:700;font-size:15px}.btn.big{color:${cream};font-size:23px}.lt,.btn.lt{color:${cream}}.link{font-size:15px;font-weight:700;text-decoration:underline;text-underline-offset:4px}
.nav{color:#f6d9bc;text-decoration:none;text-align:center;font-size:14px;font-weight:700}.nav svg{display:block}.nav span{display:block;line-height:20px}.nav.on{color:${glaze}}
.food h3{font-size:17px;line-height:20px}.food p{font-size:14.5px;line-height:19px;white-space:nowrap}.food .src{font-size:14px;letter-spacing:-.15px}.q{font-weight:700;color:${RED2}}.gr{display:flex;align-items:center;justify-content:center;gap:4px;font-size:16px}.gr input{width:34px;font-weight:700;text-align:right}
.tot{color:${cream}}.tot .row{height:36px;font-size:16px}.tot b{font-size:25px}.tot .row+.row b{font-size:19px}.note{font-size:14px;color:${cream}}
.dl{font-size:14px;line-height:18px}.wd{font-size:14px}.cell{font-size:15.5px;line-height:19px;text-align:center;padding:0 0 21px}.sel{font-weight:700}`,
  [['today', s1], ['food-check', s2], ['calendar', s3]], { wall: '#8d5a3c' })
