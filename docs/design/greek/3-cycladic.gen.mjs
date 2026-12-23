// Direction 3: white stone in hard island sun. One Aegean blue does everything: shadow, paint and sea.
import { G, P, S, athlete, at, art, brush, curve, d, dayState, ellipse, mix, move, moves, page, panel, POSE, rng, rot, rough, r1 } from './lib.mjs'
const STONE = '#efece4', LIT = '#fbfaf5', SHADE = '#c3cbd3', BLUE = '#174a86', DEEP = '#0f3768', INK = '#17263a', RED = '#8f2f1d'
let uid = 0
const LIGHT = `<filter id="relief" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="3.4" result="b"/><feDiffuseLighting in="b" surfaceScale="7" diffuseConstant="1.22" lighting-color="#fffdf6" result="l"><feDistantLight azimuth="228" elevation="52"/></feDiffuseLighting><feComposite in="SourceGraphic" in2="l" operator="arithmetic" k1="0.68" k2="0.37" result="m"/><feComposite in="m" in2="SourceAlpha" operator="in"/></filter>
<filter id="small" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="1.5" result="b"/><feDiffuseLighting in="b" surfaceScale="3.4" diffuseConstant="1.22" lighting-color="#fffdf6" result="l"><feDistantLight azimuth="228" elevation="52"/></feDiffuseLighting><feComposite in="SourceGraphic" in2="l" operator="arithmetic" k1="0.68" k2="0.37" result="m"/><feComposite in="m" in2="SourceAlpha" operator="in"/></filter>
<filter id="low" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="2" result="b"/><feDiffuseLighting in="b" surfaceScale="1.7" diffuseConstant="1.25" lighting-color="#fffdf6" result="l"><feDistantLight azimuth="228" elevation="53"/></feDiffuseLighting><feComposite in="SourceGraphic" in2="l" operator="arithmetic" k1="0.5" k2="0.53" result="m"/><feComposite in="m" in2="SourceAlpha" operator="in"/></filter>`
/** Raised stone: soft worked edges, plus a hard blue shadow thrown to the lower right. */
const carved = (inner, { f = 'relief', cast = 0, dx = 1, dy = 0.62, c = BLUE, o = 1 } = {}) => {
  const id = 'k' + ++uid
  const steps = Math.ceil(cast / 1.6)
  const sh = cast ? `<g opacity="${o}" class="sh" style="filter:url(#paint${c === BLUE ? '' : 2})">${Array.from({ length: steps }, (_, i) => `<use href="#${id}" x="${r1(((i + 1) * cast * dx) / steps)}" y="${r1(((i + 1) * cast * dy) / steps)}"/>`).join('')}</g>` : ''
  return `<defs><g id="${id}">${inner}</g></defs>${sh}<g filter="url(#${f})"><use href="#${id}"/></g>`
}
const PAINT = (id, c) => { const [r, g, b] = [1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255).toFixed(3)); return `<filter id="${id}" color-interpolation-filters="sRGB" x="-30%" y="-30%" width="180%" height="180%"><feColorMatrix values="0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 1 0"/></filter>` }
const DEFS = LIGHT + PAINT('paint', BLUE) + PAINT('paint2', '#a9b9c9')
/** A cut hollow: shadow falls from the upper left lip, the far lip catches sun. */
const hollow = (pts, floor, depth = 4, dark = '#7f93a8', lip = LIT) => { const id = 'h' + ++uid; return `<clipPath id="${id}"><path d="${d(pts)}"/></clipPath>` + S(pts.map(([x, y]) => [x + 1.2, y + 1.2]), lip, 1.8, '', true) + `<g clip-path="url(#${id})">${P(pts, dark)}${P(pts.map(([x, y]) => [x + depth, y + depth * 0.8]), floor)}</g>` }
const groove = (cp, w = 1.6) => S(d(curve(cp.map(([x, y]) => [x + 1, y + 1.2]), false, 5), false), LIT, w) + S(d(curve(cp, false, 5), false), '#8d9dae', w)
const capsule = (a, b, ra, rb) => { const t = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI; const p = []; for (let i = 0; i <= 8; i++) p.push(rot([a[0] + ra, a[1]], t + 90 + i * 22.5, a)); for (let i = 0; i <= 8; i++) p.push(rot([b[0] + rb, b[1]], t - 90 + i * 22.5, b)); return p }
/** One sculpted person: long wedge head, folded planes, no muscles and no face but the nose. */
const idol = (name, x, y, s, look = 'full', hair) => {
  const a = athlete(POSE[name]), T = (p) => move(p, x, y, s), w = '#f7f4ec'
  const limb = (l, r) => [capsule(l[0], l[1], r[0], r[1]), capsule(l[1], l[2], r[1], r[2])]
  const leg = (l) => [...limb([l.hip, l.knee, l.ankle], [7.8, 5.3, 3.2]), l.foot], arm = (l) => limb([l.shoulder, l.elbow, l.wrist], [4.7, 3.5, 2.7]).concat([capsule(l.wrist, mix(l.elbow, l.wrist, 1.27), 2.9, 1.8)])
  const n = a.p.neck, h = a.p.hip, u = [(h[0] - n[0]), (h[1] - n[1])], L = Math.hypot(...u), ux = u[0] / L, uy = u[1] / L
  const o = (t, k) => [n[0] + ux * t * L - uy * k, n[1] + uy * t * L + ux * k]
  const torso = curve([o(-0.03, 0), o(0.04, 8), o(0.2, 9.8), o(0.55, 7), o(0.92, 8.4), o(1.12, 5), o(1.12, -5), o(0.92, -8.6), o(0.55, -7), o(0.2, -9.6), o(0.04, -8)], true, 6)
  const head = a.onHead(curve([[-7.8, -9.8], [0, -11.6], [7.8, -9.8], [7.4, -2], [4.2, 6.2], [0, 9], [-4.2, 6.2], [-7.4, -2]], true, 6))
  for (const p of [head]) { const c = p.reduce((q, v) => [q[0] + v[0] / p.length, q[1] + v[1] / p.length], [0, 0]); p.forEach((v, i) => (p[i] = mix(c, v, 0.88))) }
  const nose = a.onHead([[-0.8, -4.6], [0.8, -4.6], [2, 2], [-2, 2]])
  const neck = capsule(n, a.onHead([[0, 6]])[0], 4.2, 3.8)
  const back = [...leg(a.farLeg), ...arm(a.farArm)], body = [neck, torso, ...leg(a.nearLeg)], front = arm(a.nearArm)
  if (look === 'line') { const g = (p) => P(T(p), STONE, `stroke="#4f6a88" stroke-width="1.3"`); const fuse = (ps) => ps.map(g).join('') + ps.map((p) => P(T(p), STONE)).join(''); return fuse(back) + fuse(body) + g(head) + S(T(nose.slice(1, 4)), '#4f6a88', 1.2) + fuse(front) }
  const f = look === 'worn' ? 'low' : s < 1.1 ? 'small' : 'relief', c = look === 'worn' ? '#efece4' : w
  const j = (ps, col = c) => ps.map((p) => P(T(p), col)).join('')
  const all = j(back) + j(body) + j([head]) + j(front), cast = look === 'worn' ? 0 : s > 1.5 ? 30 : 15
  const sh = cast ? carved(all, { f, cast, dy: 0.4 }) : ''
  const crack = look === 'worn' ? S(d(T([o(0.3, -12), o(0.42, -3), o(0.36, 2), o(0.5, 12)]), false), '#8d9dae', 1) : ''
  const cleft = look === 'worn' ? '' : S(d(T([mix(a.nearLeg.hip, a.nearLeg.knee, -0.1), mix(a.nearLeg.hip, a.nearLeg.knee, 0.05)]), false), '#93a3b5', 0)
  return sh + G(j(back, look === 'worn' ? c : '#e3e4e2'), `filter="url(#${f})"`) + G(j(body), `filter="url(#${f})"`) + cleft + G(j([head]), `filter="url(#${f})"`) + (look === 'worn' ? '' : P(T(nose), '#ffffff') + P(T([nose[1], nose[2], mix(nose[2], nose[3], 0.45)]), '#9fb0c1')) + G(j(front), `filter="url(#${f})"`) + crack
}
const wall = (seed, h = 844) => { const r = rng(seed); let o = P(`M0 0H390V${h}H0Z`, STONE); for (let i = 0; i < 26; i++) { const x = r(-30, 380), y = r(0, h); o += P(rough(ellipse(x, y, r(20, 70), r(2, 9), 24), 2, i, 4), i % 2 ? '#f5f3ec' : '#e8e6de', 'opacity=".7"') } for (let i = 0; i < 150; i++) { const x = r(0, 390), y = r(0, h), s = r(0.4, 1.2); o += P(ellipse(x + 0.6, y + 0.6, s, s, 6), '#fff') + P(ellipse(x, y, s, s * 0.8, 6), '#b9c2ca') } return o }
const chisel = (x0, y0, w, h, n, seed) => { const r = rng(seed); let o = ''; for (let i = 0; i < n; i++) { const x = x0 + r(0, w), y = y0 + r(0, h), l = r(7, 13), a = r(48, 62); const p = move(brush([[-l / 2, 0], [0, 0.5], [l / 2, 0]], [0.5, 2.6, 0.7]), x, y, 1, false, a); o += P(p.map(([a, b]) => [a + 1, b + 0.6]), '#fff') + P(p, '#a9b7c5') } return o }
const camera = (x, y, s) => { const f = (p) => move(p, x, y, s); return carved(P(f(curve([[-30, -14], [-14, -15.5], [-9, -23], [10, -23], [15, -15.5], [30, -14], [31, 5], [29, 22], [0, 23.5], [-29, 22], [-31, 5]], true, 6)), '#f7f4ec'), { cast: 13, c: '#0b2b55' === 1 ? BLUE : '#a9b9c9', o: 0, f: 'relief' }) + hollow(f(ellipse(0, 3, 14.5, 14.5)), '#dfe4e6', 4 * s) + carved(P(f(ellipse(0, 3, 9, 9)), BLUE), { f: 'small' }) + P(f(ellipse(-3, 0, 2.2, 1.7, 10)), '#dfe9f2') + hollow(f(ellipse(21, -7, 2.8, 2.8, 14)), '#c5d0da', 1.5) }
const block = (x, y, w, h, c, cast, seed, r = 5) => carved(P(panel(x, y, w, h, r, 0.7, seed), c), { cast, f: 'relief' })
const button = (x, y, w, h, seed, cast = 9) => carved(P(panel(x, y, w, h, 6, 0.6, seed), '#f7f4ec'), { cast, f: 'small' })
/** Row of cut cups: blue paint stands for what has been eaten. */
const cups = (x, y, w, n, r, share) => { const st = w / n; let o = ''; for (let i = 0; i < n; i++) { const cx = x + st * (i + 0.5), v = Math.max(0, Math.min(1, share * n - i)), p = rough(ellipse(cx, y, r, r * 1.04, 26), 0.35, i + 3, 5); o += hollow(p, v >= 1 ? BLUE : '#e3e5e3', r * 0.36, v >= 1 ? '#0b2850' : '#8a9db1'); if (v > 0 && v < 1) { const id = 'c' + ++uid; o += `<clipPath id="${id}"><path d="${d(p)}"/></clipPath><g clip-path="url(#${id})">${P(curve([[cx - r - 2, y + r - 2 * r * v], [cx - r * 0.3, y + r - 2 * r * v + 1], [cx + r + 2, y + r - 2 * r * v - 0.6], [cx + r + 2, y + r + 3], [cx - r - 2, y + r + 3]], true, 5), BLUE)}</g>` } } return o }
const icons = { Today: (x, y, c) => P(ellipse(x, y + 1, 6.4, 6.4, 24), c) + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => P(move(brush([[0, -10], [0, -14.5]], [2.2, 1.2]), x, y + 1, 1, false, i * 45), c)).join(''), Calendar: (x, y, c) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => P(ellipse(x - 12 + (i % 4) * 8, y - 3 + Math.floor(i / 4) * 8, 2.9, 2.9, 14), c)).join(''), Progress: (x, y, c) => [[-14, 9, 2.3], [-7, 5, 2.6], [-1, 6, 2.8], [5, 0, 3], [12, -5, 3.3]].map(([a, b, r]) => P(ellipse(x + a, y + b, r, r * 0.92, 14), c)).join('') }
/** Navigation is a whitewashed stair; the step you are on is painted. */
const stair = (on) => { const Y = [778, 764, 750]; let o = ''; [2, 1, 0].forEach((i) => { const x = i * 130, k = Object.keys(icons)[i] === on; const p = curve([[x - 3, Y[i] + 2], [x + 4, Y[i]], [x + 66, Y[i] + 1], [x + 128, Y[i]], [x + 133, Y[i] + 3], [x + 133, 860], [x - 3, 860]], true, 1); void p; const q = rough([...Array.from({ length: 20 }, (_, j) => [x - 1 + j * 6.9, Y[i]]), [x + 131, 850], [x - 1, 850]], 0.6, i + 2, 4); o += P(q, k ? BLUE : '#dfe3e4') + P([[x - 1, Y[i]], [x + 131, Y[i]], [x + 131, Y[i] + 7], [x - 1, Y[i] + 7]], k ? '#3a6fae' : LIT) + (i < 2 ? P([[x + 131, Y[i + 1]], [x + 131, Y[i]], [x + 131 - 22, Y[i]]], BLUE, 'opacity="0"') : '') + (i ? P([[x - 1, Y[i] + 7], [x + 5, Y[i] + 7], [x + 5, 850], [x - 1, 850]], k ? DEEP : '#a9b9c9') : '') + icons[Object.keys(icons)[i]](x + 65, Y[i] + 26, k ? '#fff' : INK) }); return o }
const stairText = (on) => Object.keys(icons).map((k, i) => at(i * 130 + 8, [778, 764, 750][i] + 4, 114, 60, 'nav' + (k === on ? ' on' : ''), `<span>${k}</span>`, 'a', 'href="#"')).join('')
const ledge = (y, h) => { const top = rough([...Array.from({ length: 58 }, (_, i) => [-4 + i * 7, y]), [396, y + h], [-4, y + h]], 0.7, 3, 5); return P(top, '#e2e5e5') + P(`M-2 ${y}H392V${y + 5}H-2Z`, LIT) }
const boat = (x, y, s) => G(P(move(curve([[-17, -3], [-9, 2], [8, 2], [18, -5], [13, 6], [-11, 6]], true, 4), x, y, s), '#f7f4ec') + P(move([[-1, -1], [-1, -25], [13, -4]], x, y, s), '#f7f4ec') + P(move([[-4, -2], [-4, -19], [-12, -4]], x, y, s), '#d3dbe2'))

const clipBand = (id, y0, y1) => `<clipPath id="${id}"><path d="M0 ${y0}H390V${y1}H0Z"/></clipPath>`
// ---------------------------------------------------------------- Today
const s1 = art(`<defs>${DEFS}${clipBand('b1', 74, 290)}</defs>` + wall(3) + G(
  G(P(ellipse(150, 164, 62, 61, 70), '#f9f7f0') + chisel(100, 112, 100, 100, 0, 3), '') + idol('pull', 40, 292 - 178, 1.78, 'worn') + idol('push', 176, 292 - 204, 2.04, 'full') + idol('sit', 336, 292 - 148, 1.48, 'line'), 'clip-path="url(#b1)"') +
  ledge(290, 34) + groove([[0, 325], [120, 325.5], [260, 324.6], [390, 325]]) + chisel(262, 104, 36, 40, 0, 4) +
  button(250, 366, 120, 46, 5, 8) + cups(18, 485, 354, 17, 8.8, 1240 / 2550) + cups(18, 548, 354, 19, 5.6, 52 / 95) +
  block(20, 580, 346, 92, BLUE, 0, 8, 7) + camera(84, 627, 1.08) + stair('Today')) +
  at(20, 14, 270, 0, 'h1', 'Wednesday 23 December', 'h1') + at(20, 45, 300, 0, '', 'Gaining: 58.0 kg now, 64 kg goal', 'p') + at(290, 18, 80, 0, 'word r', 'Evexia') +
  at(14, 299, 100, 0, 'day', 'Tue, missed') + at(120, 299, 150, 0, 'day on c', 'Wed, today') + at(290, 299, 86, 0, 'day r', 'Thu, rest') +
  at(20, 335, 350, 0, 'h2', 'Push day at home, 25 min', 'h2') + at(20, 365, 208, 0, '', moves()) + at(250, 366, 120, 46, 'btn', 'Mark as done', 'button') +
  at(20, 443, 350, 0, 'row', '<span>Eaten, about</span><span><b>1,240</b> of 2,550 kcal</span>') + at(20, 507, 350, 0, 'row', '<span>Protein, about</span><span><b>52</b> of 95 g</span>') +
  at(20, 580, 346, 92, 'btn big', '<span style="position:absolute;left:124px;top:31px">Take a food photo</span>', 'button') + at(100, 684, 190, 44, 'link', 'Type it instead', 'button') + stairText('Today')

// ---------------------------------------------------------------- foods, tinted like old paint on stone
const rice = (x, y, r) => { const q = rng(8); let g = ''; for (let i = 0; i < r * 1.7; i++) { const a = q(0, 360), t = Math.sqrt(q()) * r * 0.86; g += P(move(ellipse(0, 0, r * 0.085 + 0.5, r * 0.035 + 0.3, 10), x + t * Math.cos(a), y + t * Math.sin(a) * 0.84, 1, false, q(0, 180)), i % 3 ? '#ffffff' : '#c2ccd5') } return carved(P(rough(ellipse(x, y, r, r * 0.86, 40), r * 0.05, 4, 5), '#fbfaf5'), { cast: r * 0.22, f: r > 30 ? 'relief' : 'small' }) + g }
const egg = (x, y, r) => carved(P(rough(ellipse(x, y, r, r * 0.88, 40), r * 0.08, 31, 6), '#fffdf6'), { cast: r * 0.16, f: 'small' }) + carved(P(ellipse(x + r * 0.06, y - r * 0.02, r * 0.44, r * 0.43), '#e8a52c'), { f: 'small' })
const stew = (x, y, r) => carved(P(rough(ellipse(x, y, r, r * 0.76, 40), r * 0.05, 12, 5), '#7b3a22'), { f: 'small' }) + [[-0.4, -0.2, -12], [0.42, -0.16, 24], [0.02, 0.32, 4]].map(([a, b, t]) => carved(P(move(curve([[-16, -4], [-8, -11], [6, -11], [16, -5], [15, 6], [4, 11], [-10, 10], [-17, 4]], true, 6), x + a * r, y + b * r, r / 42, false, t), '#c9824f'), { f: 'small' })).join('') + P(move(curve([[-12, 0], [-2, -4], [12, 0], [-2, 4]], true, 5), x + r * 0.42, y + r * 0.42, r / 42, false, -28), '#4d6b4b')
const s2 = art(`<defs>${DEFS}${clipBand('b2', 58, 330)}</defs>` + wall(6) + G(
  carved(P(rough([...ellipse(195, 190, 126, 116, 90)], 1, 5, 9), '#f4f1e9') + [0, 180].map((a) => P(move(curve([[-20, -10], [-8, -13], [8, -13], [20, -10], [22, 12], [-22, 12]], true, 6), 195, 190, 1, false, a + 90).map(([px, py]) => [px + (a ? -128 : 128), py]), '#f4f1e9')).join(''), { cast: 74, dy: 0.5 }) + hollow(ellipse(195, 190, 103, 95, 80), '#eeece5', 15, BLUE) + [[326, 190], [64, 190]].map(([x, y]) => hollow(ellipse(x, y, 4.5, 4.5, 18), BLUE, 2, '#0b2850')).join('') +
  rice(166, 168, 40) + egg(236, 162, 29) + stew(206, 222, 42), 'clip-path="url(#b2)"') +
  groove([[20, 422], [120, 422.5], [260, 421.6], [370, 422]]) + groove([[20, 524], [120, 523.6], [260, 524.5], [370, 524]]) + hollow(panel(8, 424, 374, 99, 5, 0.5, 5), '#dbe6f0', 4, '#7f9cbb') + rice(44, 374, 20) + stew(46, 466, 23) + egg(44, 564, 20) +
  [[290, 350, 0], [290, 440, 1], [290, 540, 0]].map(([x, y, q]) => hollow(panel(x, y, 80, 44, 5, 0.4, y), '#fdfcf9', 3, q ? RED : '#5f7a96') + (q ? S(panel(x, y, 80, 44, 5, 0.4, y), RED, 2.2, '', true) : S(panel(x, y, 80, 44, 5, 0.4, y), '#5f7a96', 1.2, '', true))).join('') +
  P(rough([...Array.from({ length: 58 }, (_, i) => [-4 + i * 7, 608]), [396, 850], [-4, 850]], 0.7, 8, 5), BLUE) + P('M-2 608H392V614H-2Z', '#3a6fae') + S(d(curve([[-5, 822], [60, 818], [120, 823], [200, 818], [280, 823], [395, 818]], false, 6), false), '#3a6fae', 1.4) + boat(338, 814, 0.8) +
  carved(P(panel(20, 706, 210, 58, 6, 0.6, 5), '#f7f4ec'), { cast: 10, c: DEEP, o: 0, f: 'small' }) + S(panel(242, 707, 128, 56, 6, 0.6, 9), '#f7f4ec', 1.8, '', true)) +
  at(8, 7, 44, 44, '', `<svg width="44" height="44">${P(brush([[28, 11], [16, 22], [28, 33]], [2, 4.2, 2], { straight: true }), INK)}</svg>`, 'button', 'aria-label="Back"') + at(52, 14, 300, 0, 'h1', 'Check your meal', 'h1') +
  [[342, 'White rice, cooked', '240 to 280 kcal', 'USDA', 200], [431, 'Chicken adobo', '270 to 390 kcal', 'Our recipe, estimated', 150, 1], [532, 'Egg, fried', '80 to 100 kcal', 'USDA', 46]].map(([y, n, k, src, g, q]) => at(82, y, 206, 0, 'food', `<h3>${n}</h3><p>${k}</p>${q ? '<p class="q">Not sure, please check</p>' : ''}<p>Source: ${src}</p>`) + at(290, y + (q ? 9 : 8), 80, 44, 'gr', `<input aria-label="${n}, grams" value="${g}"><span>g</span>`, 'label')).join('') +
  at(20, 626, 350, 0, 'tot', '<div class="row"><span>Total</span><b>590 to 770 kcal</b></div><div class="row"><span>Protein</span><b>36 to 46 g</b></div>') +
  at(20, 706, 210, 58, 'btn', 'Save meal', 'button') + at(242, 706, 128, 58, 'btn lt', 'Add a food', 'button') + at(20, 782, 290, 0, 'note', 'Estimate only, not medical advice.', 'p')

// ---------------------------------------------------------------- Calendar
const X = [27, 80, 146, 220, 269, 320, 364]
let holes = ''
for (let n = 1; n <= 31; n++) {
  const x = 39 + (n % 7) * 52, y = 330 + Math.floor(n / 7) * 47, k = dayState(n), p = rough(ellipse(x, y, 18, 18, 34), 0.4, n, 5)
  if (k === 'done') holes += hollow(p, BLUE, 4, '#0b2850')
  else if (k === 'rest') holes += carved(P(rough(ellipse(x, y, 16.5, 15, 34), 1, n, 5), '#f9f7f0'), { cast: 5, f: 'small', c: '#a9b9c9' })
  else if (k === 'missed') holes += hollow(rough(ellipse(x, y, 17.5, 17, 34), 1.3, n, 2), '#e6e6e1', 2, '#b4c0cb') + S([[x + 9, y - 21], [x + 6, y - 13], [x + 11, y - 9], [x + 9, y - 4]], '#7f93a8', 1.2) + S([[x - 15, y + 17], [x - 10, y + 12], [x - 12, y + 8]], '#7f93a8', 1.2)
  else if (k === 'today') { const id = 'td'; const q = rough(ellipse(x, y, 21, 21, 40), 0.4, 3, 5); holes += hollow(q, '#fdfcf9', 4, '#7f93a8') + `<clipPath id="${id}"><path d="${d(q)}"/></clipPath><g clip-path="url(#${id})">${P(curve([[x - 24, y + 9], [x - 6, y + 10.5], [x + 24, y + 8.5], [x + 24, y + 26], [x - 24, y + 26]], true, 5), BLUE)}</g>` + S(q, BLUE, 2.6, '', true) }
  else holes += hollow(p, '#e6e8e6', 4, '#8a9db1')
}
const g3 = 196
const s3 = art(`<defs>${DEFS}${clipBand('b3', 50, g3)}</defs>` + wall(9) + G(idol('squat', X[0] - 2, g3 - 98, 0.98) + idol('pull', X[1], g3 - 112, 1.12, 'worn') + idol('push', X[2] - 2, g3 - 106, 1.06) + [['sit', 0.92], ['lunge', 0.96], ['walk', 1.06], ['lean', 0.74]].map(([n, s], i) => idol(n, X[i + 3] - (i === 3 ? 0 : 2), g3 - 99 * s, s, 'line')).join(''), 'clip-path="url(#b3)"') + ledge(g3, 47) + groove([[0, 244], [120, 244.5], [260, 243.6], [390, 244]]) + holes +
  P(rough([...Array.from({ length: 58 }, (_, i) => [-4 + i * 7, 568]), [396, 850], [-4, 850]], 0.7, 8, 5), '#e2e5e5') + P('M-2 568H392V574H-2Z', LIT) + block(248, 648, 122, 48, BLUE, 0, 5) + stair('Calendar')) +
  at(20, 14, 350, 0, 'h1', '21 to 27 December', 'h1') +
  [['Mon', 'Done'], ['Tue', 'Missed'], ['Wed', 'Today'], ['Thu', 'Rest'], ['Fri', 'Legs'], ['Sat', 'Walk'], ['Sun', 'Rest']].map(([a, b], i) => at(X[i] - 30, 204, 60, 0, 'dl c' + (i === 2 ? ' on' : ''), `<b>${a}</b><br>${b}`)).join('') +
  at(20, 251, 300, 0, 'h2', 'December 2026', 'h2') + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((q, i) => at(14 + i * 52, 284, 50, 0, 'wd c', q)).join('') +
  Array.from({ length: 31 }, (_, i) => i + 1).map((n) => { const k = dayState(n); return at(14 + (n % 7) * 52, 307 + Math.floor(n / 7) * 47, 50, 46, 'cell ' + k, n, 'button', `aria-label="${n} December, ${k === 'next' ? 'upcoming' : k}"`) }).join('') +
  at(20, 584, 300, 0, 'h2', 'Wednesday 23 December', 'h2') + at(20, 612, 300, 0, '', 'Push day at home, 25 min', 'p') + at(20, 644, 206, 0, '', moves()) + at(248, 648, 122, 48, 'btn lt', 'Mark as done', 'button') + stairText('Calendar')

page('greek-3-cycladic.html', 'Greek 3, Cycladic', `
body{font-family:Commissioner,"Segoe UI",sans-serif;color:${INK};font-size:15px;font-weight:400}
.h1{font-size:22px;font-weight:300;letter-spacing:-.2px;line-height:1.3;white-space:nowrap}.h2{font-size:18px;font-weight:500;line-height:1.3}.word{font-size:18px;font-weight:600;color:${BLUE}}
.day{font-size:13.5px;white-space:nowrap}.on{font-weight:700}.moves li{height:24px}.moves b{font-weight:600}.row b{font-size:22px;font-weight:600}
.btn{font-weight:600;font-size:15px;white-space:nowrap}.btn.big{font-size:21px;font-weight:500;color:#fff}.lt,.btn.lt{color:#fff}.link{font-size:15px;font-weight:600;color:${BLUE};text-decoration:underline;text-underline-offset:5px}
.nav{text-align:center;text-decoration:none;color:${INK};font-size:14px;font-weight:500;padding-top:37px}.nav.on{color:#fff;font-weight:600}
.food h3{font-size:16px;font-weight:600;line-height:20px}.food p{font-size:14px;line-height:19px;white-space:nowrap}.food .q{color:#7d2414;font-weight:600}.gr{display:flex;align-items:center;justify-content:center;gap:4px;font-size:16px}.gr input{width:36px;font-weight:600;text-align:right}
.tot{color:#fff}.tot .row{height:34px}.tot b{font-size:24px;font-weight:500}.tot .row+.row b{font-size:18px}.note{font-size:14px;color:#fff}
.dl{font-size:13px;line-height:17px}.dl b{font-weight:500}.dl.on b{font-weight:700}.wd{font-size:13.5px}.cell{font-size:16px;font-weight:500}.cell.done{color:#fff}.cell.today{font-weight:700;padding-bottom:9px}`,
  [['today', s1], ['food-check', s2], ['calendar', s3]], { commissioner: true, wall: '#9fb1c2' })
