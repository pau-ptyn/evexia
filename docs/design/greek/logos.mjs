// Five Greek logos. node logos.mjs writes logo-1.svg to logo-5.svg and logos.html
import fs from 'fs'
import path from 'path'
import { G, HERE, P, S, brush, curve, d, ellipse, mix, move, rng, rot, rough } from './lib.mjs'
import { VASE, vaseFigure } from './black-figure.mjs'
const { glaze, clay, cream, red } = VASE
const BLUE = '#1d4e6b'

// 1. Long jumper with halteres. Arms, thigh and feet are the three bars of an epsilon.
const JUMP = { hip: [-22, 73], neck: [-17, 42], head: [-4, 32], turn: 10, bend: 6, nearFoot: [[-1, 95], 0, -1], farFoot: [[6, 94], 0, -1], nearHand: [[19, 42], 0, 1, 1], farHand: [[26, 37], 0, 1, 1] }
const halter = (x, y, s, fill, edge) => {
  const st = [[-13, -5.5], [-7, -6.5], [0, -4.6], [7, -6.5], [14, -5], [15.5, 1], [12, 5.5], [6, 6], [0, 5], [-6, 6], [-12, 5], [-15, 0]]
  return P(rough(move(curve(st), x, y, s), 0.2, 4), fill, `stroke="${edge}" stroke-width="1"`)
}
const jumper = (c, detail = 2) => G(vaseFigure(JUMP, { c, detail, line: detail > 1 ? 1 : 1.7, back: halter(31, 36, 0.8, c.wash, c.glaze), extra: (a) => halter(24, 42, 0.92, c.cream, c.glaze) + (detail > 1 ? P(brush([[31, 38], [32, 42], [31, 46]], [0.2, 0.9, 0.2]), c.glaze) + P(brush([[15, 38], [14, 42], [15, 46]], [0.2, 0.9, 0.2]), c.glaze) : '') + P(curve(a.nearArm.hand.filter((_, i) => i % 5 === 0)), c.glaze, `stroke="${c.clay}" stroke-width=".8"`) }), `transform="translate(92,-33) scale(2.2)"`)

// 2. Drinking cup from above. The runner appears when the cup is empty.
const RUN = { hip: [0, 56], neck: [7, 28], head: [14, 17], turn: 6, bend: 1, nearFoot: [[27, 84], -4, -1], farFoot: [[-31, 66], 92, -1], nearHand: [[-23, 37], -120, 1], farHand: [[35, 27], -40, 1] }
const cup = (c, small) => {
  const ring = (r, s, amp = 0.8) => rough(ellipse(100, 100, r, r, 90), amp, s, 10)
  const h = (f) => brush([[f * 62, -22], [f * 92, -26], [f * 101, -4], [f * 92, 21], [f * 62, 20]].map(([x, y]) => [100 + x, 100 + y]), [15, 11, 10, 11, 15], { amp: 0.4, seed: 5 })
  let tongues = ''
  for (let i = 0; i < 34; i++) { const a = (i / 34) * 360 + (i % 3) * 0.7; tongues += P(brush([[0, -68.5], [0.6, -63], [0, -57.5]], [2.2, 6 + (i % 4) * 0.4, 2], { amp: 0.2, seed: i + 2 }).map((p) => { const q = rot(p, a); return [q[0] + 100, q[1] + 100] }), i % 2 ? c.glaze : c.red) }
  return G(P(h(1), c.glaze) + P(h(-1), c.glaze) + P(ring(78, 2), c.glaze) + (small ? P(ring(60, 5, 0.5), c.clay) : P(ring(70, 3, 0.5), c.clay) + tongues + P(ring(55.6, 4, 0.5), c.glaze) + P(ring(52.6, 6, 0.4), c.clay)) +
    G(vaseFigure(RUN, { c, detail: small ? 0 : 2, line: small ? 0.5 : 0.9 }), `transform="translate(${small ? 97 : 97.5},${small ? 34 : 44}) scale(${small ? 1.24 : 1.06})"`), 'transform="translate(100,100) scale(.94) translate(-100,-100)"')
}

// 3. Eye-cup: cups painted with eyes, so the cup looks back at you while you drink.
const eyeCup = (c, small) => {
  const bowl = [[14, 66], [20, 63], [100, 60.5], [180, 63], [186, 66], [181, 84], [166, 104], [142, 120], [116, 128], [110, 136], [109, 147], [116, 154], [136, 159], [139, 165], [120, 168], [80, 168], [61, 165], [64, 159], [84, 154], [91, 147], [90, 136], [84, 128], [58, 120], [34, 104], [19, 84]]
  const handle = (f) => brush([[f * 78, -20], [f * 89, -25], [f * 96, -36], [f * 92, -47], [f * 82, -47], [f * 78, -41]].map(([x, y]) => [100 + x, 100 + y]), [10, 7, 6, 5.5, 5.5, 5], { amp: 0.3, seed: 8 })
  const eye = (f) => {
    const m = (p) => p.map(([x, y]) => [100 + f * x, y])
    const lid = m([[13, 93], [20, 82], [35, 75], [51, 79], [67, 93], [56, 102], [38, 107], [22, 102]])
    const lidc = curve(lid, true, 8)
    const cx = 100 + f * 36
    return P(lidc, c.cream) + (small ? '' : P(brush(m([[10, 91], [19, 79.5], [35, 72.5], [52, 76.5], [73, 93]]), [0.8, 2.6, 3, 2.4, 0.6]), c.clay)) +
      P(rough(ellipse(cx, 90.5, small ? 14 : 14.4, small ? 14 : 14.2, 40), 0.35, 3), c.red) + (small ? '' : P(ellipse(cx, 90.5, 11, 10.8), c.cream)) + P(rough(ellipse(cx, 90.5, small ? 9 : 9.2, small ? 9 : 9.2), 0.3, 7), c.glaze) + (small ? '' : P(ellipse(cx, 90.5, 2.6, 2.6), c.clay)) +
      (small ? '' : P(brush(m([[17, 68.5], [32, 64.2], [52, 66.5], [70, 77]]), [0.8, 2.8, 2.6, 0.6]), c.clay))
  }
  return P(handle(1), c.glaze) + P(handle(-1), c.glaze) + P(rough(curve(bowl, true, 8), 0.5, 11), c.glaze) + eye(1) + eye(-1) +
    (small ? '' : P(brush([[100, 80], [97.5, 92], [95, 101], [100, 104], [105, 101]], [0.6, 1.8, 2.2, 2, 0.6]), c.clay) + P(brush([[42, 113], [70, 121], [100, 124], [130, 121], [158, 113]], [0.4, 1.8, 2, 1.8, 0.4]), c.clay) + P(brush([[88, 141], [100, 143], [112, 141]], [0.8, 2.2, 0.8]), c.red) + P(brush([[70, 162.5], [100, 164.5], [130, 162.5]], [0.3, 1.2, 0.3]), c.clay))
}

// 4. Little owl of Athens. The breast feathers are barley grains, the daily food.
const owl = (c, small) => {
  const body = curve([[70, 40], [78, 30], [100, 26], [122, 30], [131, 41], [132, 58], [139, 78], [146, 104], [141, 132], [124, 154], [108, 163], [92, 163], [72, 152], [57, 130], [53, 104], [60, 80], [68, 60]], true, 8)
  const tail = curve([[62, 128], [50, 150], [36, 176], [44, 182], [60, 178], [80, 158]], true, 6)
  const wing = curve([[64, 72], [80, 66], [96, 78], [101, 100], [92, 124], [72, 146], [50, 168], [43, 170], [50, 146], [54, 118], [56, 92]], true, 8)
  const foot = (x, s) => [[0, 0], [8, 3], [-7, 3]].map(([a, b], i) => P(brush([[x, 160], [x + 1, 172], [x + a * 1.1 + 1, 180 + b]], [5, 4, 2.2], { seed: s + i, amp: 0.2 }), c.glaze)).join('')
  let f = ''
  const rr = rng(6)
  if (!small) {
    // rows of cut feathers on the wing, long flight feathers below
    for (let r = 0; r < 5; r++) for (let i = 0; i < 4 - (r > 2); i++) { const x = 64 + i * 9 + (r % 2) * 4 - r * 0.8, y = 82 + r * 9 - i * 1.4; f += P(brush([[x - 4, y - 3], [x - 0.6, y + 4 + rr(-0.6, 0.6)], [x + 4, y - 2.6]], [0.3, 1.5, 0.3]), c.clay) }
    for (let i = 0; i < 6; i++) f += P(brush([[90 - i * 6, 126 - i * 0.6], [76 - i * 4.4, 142 + i * 1], [58 - i * 2, 160 + i * 1.2]], [0.3, 1.5, 0.4]), c.clay)
    for (let r = 0; r < 7; r++) for (let i = 0; i < 4; i++) { const x = 107 + i * 8 + (r % 2) * 4 - (r > 4 ? (r - 4) * 5 : 0), y = 80 + r * 10; if (x < 141 - Math.abs(r - 3) * 2.2 && x > 100 - (r > 3 ? (r - 3) * 7 : -4)) f += P(brush([[x + 0.8, y - 4], [x, y], [x - 0.8, y + 3.6]], [0.4, 3.6, 0.5]), c.clay) + P(brush([[x + 0.5, y - 2], [x - 0.4, y + 2]], [0.3, 0.7]), c.glaze) }
  }
  const eye = (x) => P(rough(ellipse(x, 49, small ? 17 : 14.5, small ? 17 : 14.5), 0.4, x), small ? c.cream : c.clay) + (small ? '' : P(ellipse(x, 49, 12.3, 12.3), c.cream)) + P(rough(ellipse(x, 49, small ? 8.5 : 6.4, small ? 8.5 : 6.6), 0.3, x + 1), c.glaze)
  return foot(92, 3) + foot(114, 9) + P(rough(tail, 0.5, 4), c.glaze) + P(rough(body, 0.6, 5), c.glaze) + P(rough(wing, 0.4, 9), c.glaze, `stroke="${c.clay}" stroke-width="${small ? 5 : 1.6}"`) + (small ? '' : P(brush([[62, 78], [76, 73], [92, 82]], [1, 5.4, 1.5]), c.red)) + f + eye(84) + eye(118) + P(curve([[101, 50], [105, 57], [101, 70], [97, 57]], true, 5), small ? c.clay : c.red, small ? '' : `stroke="${c.clay}" stroke-width="1.2"`) +
    (small ? '' : P(brush([[72, 37], [84, 32], [96, 38], [101, 47], [106, 38], [118, 32], [130, 37]], [0.6, 2.4, 1.6, 1.4, 1.6, 2.4, 0.6]), c.clay) + [72, 80, 88, 96, 104, 112, 120].map((x, i) => P(brush([[x + 3, 76 - Math.abs(i - 3)], [x + 4.4, 71]], [1.2, 0.4]), i < 3 ? 'none' : c.clay)).join(''))
}

// 5. Epsilon of an early stone inscription, half of its red paint still in the cut.
const stone = (c, small) => {
  const W = small ? 1.25 : 1
  const bars = [[[72, 34], [64, 168], [24, 18, 18, 26]], [[72, 49], [146, 30], [16, 15, 17, 27]], [[69, 97], [131, 81], [15, 14, 15, 23]], [[66, 146], [144, 128], [16, 15, 17, 27]]]
  let o = ''
  if (!small) {
    const slab = rough([[22, 20], [60, 13], [112, 15], [160, 8], [181, 34], [176, 62], [186, 88], [170, 112], [178, 146], [160, 184], [118, 180], [92, 190], [52, 184], [24, 190], [14, 150], [21, 112], [12, 74]], 1.5, 3, 2)
    o += P(move(slab, 5, 6), '#8f8877') + P(slab, '#e7e0d0')
    const rr = rng(12)
    // marks of the toothed chisel
    for (let i = 0; i < 120; i++) { const x = rr(22, 170), y = rr(18, 180), a = rr(-0.5, 0.1); o += P(brush([[x, y], [x + rr(4, 11), y + rr(4, 11) * a]], [0.2, rr(0.5, 1.2)], { straight: true }), i % 3 ? '#cfc6b2' : '#f6f1e6', `opacity="${0.8}"`) }
  }
  const cutBar = ([a, b, w], i) => {
    const pts = [a, mix(a, b, 0.33), mix(a, b, 0.7), b].map((p, k) => [p[0] + (k % 2 ? 0.6 : -0.4), p[1] + (k % 2 ? -0.5 : 0.4)])
    const all = brush(pts, w.map((q) => q * W), { amp: 0.4, seed: i + 2 })
    const n = all.length / 2
    const mid = pts.length && curve([mix(a, b, 0.05), ...pts.slice(1, 3), mix(a, b, 0.94)], false, 8)
    return { all, one: [...all.slice(0, n), ...[...mid].reverse()], two: [...all.slice(n), ...mid] }
  }
  const cuts = bars.map(cutBar)
  if (small) return cuts.map((q) => P(q.all, c.glaze)).join('')
  const paint = ['#7a2015', '#b33d26', '#5d5647', '#a39a86']
  cuts.forEach((q) => { o += P(q.all, '#fffaf0', 'transform="translate(1.4,1.7)"') })
  cuts.forEach((q, i) => { o += P(q.all, i < 3 ? '#cf6a4e' : '#c4baa4') })
  cuts.forEach((q, i) => { const r = i === 0 || i === 1 || i === 2; o += P(i ? q.one : q.two, r ? paint[0] : paint[2]) + P(i ? q.two : q.one, r ? paint[1] : paint[3]) })
  // paint worn away down the stem and on the middle bar
  const rr = rng(31)
  for (let i = 0; i < 60; i++) { const t = rr(0.5, 1) ** 0.7, p = mix(bars[0][0], bars[0][1], t); o += P(rough(ellipse(p[0] + rr(-7, 7), p[1], rr(0.5, 1.8) * t, rr(0.7, 2.6) * t, 9), 0.6, i, 2), rr() < 0.5 ? '#a39a86' : '#6d6553', 'opacity=".85"') }
  return o
}

const vc = VASE
const rev = { glaze: '#1c1411', clay, cream, red: '#8a2a1e', wash: clay }
const LOGOS = [
  { name: 'Long jumper', note: 'Greek jumpers swung stone weights. The pose also makes the letter epsilon.', big: jumper(vc), small: jumper({ ...vc, red: glaze }, 0), icon: clay, col: glaze },
  { name: 'Runner in the cup', note: 'A cup seen from above. Finish the drink and the runner appears.', big: cup(vc), small: cup(vc, true), icon: '#efe0c4', col: glaze },
  { name: 'Eye-cup', note: 'Cups were painted with eyes. This one looks at your food.', big: eyeCup(vc), small: eyeCup(vc, true), icon: clay, col: glaze },
  { name: 'Owl and barley', note: 'The owl of Athens. Its breast feathers are grains of barley.', big: owl(vc), small: owl(vc, true), icon: clay, col: glaze },
  { name: 'Cut in stone', note: 'An early epsilon cut by hand, with old red paint in it.', big: stone(vc), small: stone({ glaze: '#8a2a1e' }, true), icon: '#e7e0d0', col: '#5d2016' },
]
const svg = (inner, size, bg = '', more = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 200 200" ${more}>${bg}${inner}</svg>`
LOGOS.forEach((l, i) => {
  fs.writeFileSync(path.join(HERE, `logo-${i + 1}.svg`), svg(l.big, 200, '<title>Evexia</title>', 'role="img" aria-label="Evexia"'))
  fs.writeFileSync(path.join(HERE, `logo-${i + 1}-small.svg`), svg(l.small, 24, '<title>Evexia</title>', 'role="img" aria-label="Evexia"'))
})
const tile = (c, i) => P(rough(curve([[10, 22], [22, 10], [100, 7], [178, 10], [190, 22], [193, 100], [190, 178], [178, 190], [100, 193], [22, 190], [10, 178], [7, 100]], true, 8), 1.2, i + 5), c)
const iconOf = (l, i) => svg(i === 4 ? G(l.big.replace(/<path[^>]*fill="#8f8877"[^>]*>/, ''), 'transform="translate(100,100) scale(1.13) translate(-98,-100)" clip-path="url(#k)"') + '<defs><clipPath id="k"><rect x="8" y="8" width="184" height="184" rx="26"/></clipPath></defs>' : G(l.big, 'transform="translate(100,100) scale(.8) translate(-100,-100)"'), 128, tile(l.icon, i))
const f = fs.readFileSync(path.join(HERE, '../../../frontend/node_modules/@fontsource-variable/commissioner/files/commissioner-latin-full-normal.woff2')).toString('base64')
fs.writeFileSync(path.join(HERE, 'logos.html'), `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Evexia, five Greek logos</title><style>@font-face{font-family:Commissioner;font-weight:100 900;src:url(data:font/woff2;base64,${f})}
*{box-sizing:border-box;margin:0}body{width:1600px;background:#efe6d6;color:#1c1411;font:16px/1.4 Commissioner,sans-serif;padding:44px 40px;display:grid;grid-template-columns:repeat(5,1fr);gap:28px}
h2{font-size:21px;font-weight:650;font-variation-settings:"FLAR" 100,"VOLM" 60}p{height:68px;color:#4d3d33;font-size:15px}.lock{display:flex;align-items:center;gap:12px;height:84px;font-size:36px;font-weight:600;font-variation-settings:"FLAR" 100,"VOLM" 100}.r{display:flex;align-items:end;gap:26px;margin-top:20px}svg{display:block;flex:none}</style>
${LOGOS.map((l, i) => `<section><h2>${i + 1}. ${l.name}</h2><p>${l.note}</p>${svg(l.big, 270)}<div class="lock" style="color:${l.col}">${svg(i === 4 ? l.small : l.big, 64)}Evexia</div><div class="r">${iconOf(l, i)}${svg(l.small, 48)}${svg(l.small, 24)}</div></section>`).join('')}</html>`)
