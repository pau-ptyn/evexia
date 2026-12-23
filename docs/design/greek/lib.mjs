// Shared drawing helpers for the Greek directions. No packages. Same seed, same drawing.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
export const HERE = path.dirname(fileURLToPath(import.meta.url))
export const r1 = (n) => +n.toFixed(1)
export const r2 = (n) => +n.toFixed(2)
export function rng(seed) {
  let s = (seed * 7919 + 13) % 2147483647
  const next = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  next()
  return (a = 0, b = 1) => a + (b - a) * next()
}
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
export const rot = ([x, y], deg, [cx, cy] = [0, 0]) => {
  const a = (deg * Math.PI) / 180
  return [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]
}
/** Catmull-Rom through control points, sampled to a polygon. */
export function curve(cp, close = true, steps = 7) {
  const n = cp.length
  const at = (i) => (close ? cp[(i + n) % n] : cp[Math.max(0, Math.min(n - 1, i))])
  const out = []
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    for (let k = 0; k < steps; k++) {
      const t = k / steps
      const f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)
      out.push([f(0), f(1)])
    }
  }
  if (!close) out.push(cp[n - 1])
  return out
}
/** Slightly uneven edge, as a hand would leave it. Slow noise, not jitter. */
export function rough(pts, amp = 0.3, seed = 1, wave = 9) {
  const rr = rng(seed)
  const n = Math.max(3, Math.round(pts.length / wave))
  const v = Array.from({ length: n }, () => [rr(-amp, amp), rr(-amp, amp)])
  return pts.map((p, i) => {
    const x = (i / pts.length) * n
    const k = Math.floor(x)
    const t = (1 - Math.cos((x - k) * Math.PI)) / 2
    const m = mix(v[k % n], v[(k + 1) % n], t)
    return [p[0] + m[0], p[1] + m[1]]
  })
}
export const d = (pts, close = true) => 'M' + pts.map((p) => `${r2(p[0])} ${r2(p[1])}`).join('L') + (close ? 'Z' : '')
export const move = (pts, x, y, s = 1, flip = false, deg = 0) => pts.map((p) => { const q = deg ? rot(p, deg) : p; return [x + (flip ? -q[0] : q[0]) * s, y + q[1] * s] })
/** Brush or graver line whose width changes along the way. widths: list of full widths. */
export function brush(cp, widths, { steps = 8, amp = 0, seed = 1, straight = false } = {}) {
  const p = straight ? cp : curve(cp, false, steps)
  const L = []
  const R = []
  p.forEach((q, i) => {
    const a = p[Math.max(0, i - 1)]
    const b = p[Math.min(p.length - 1, i + 1)]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]
    const x = (i / (p.length - 1)) * (widths.length - 1)
    const k = Math.min(widths.length - 2, Math.floor(x))
    const w = (widths[k] + (widths[k + 1] - widths[k]) * (x - k)) / 2
    L.push([q[0] + n[0] * w, q[1] + n[1] * w])
    R.push([q[0] - n[0] * w, q[1] - n[1] * w])
  })
  const all = [...L, ...R.reverse()]
  return amp ? rough(all, amp, seed, 5) : all
}
export const P = (pts, fill, more = '') => `<path d="${typeof pts === 'string' ? pts : d(pts)}" fill="${fill}" ${more}/>`
export const S = (pts, stroke, w, more = '', close = false) => `<path d="${typeof pts === 'string' ? pts : d(pts, close)}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`
export const G = (inner, more = '') => `<g ${more}>${inner}</g>`
export const inside = (pts, x, y) => {
  let c = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}
export const ellipse = (cx, cy, rx, ry, n = 40, a0 = 0) => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos(a0 + (i / n) * 2 * Math.PI), cy + ry * Math.sin(a0 + (i / n) * 2 * Math.PI)])

// ---------------------------------------------------------------- the athlete
// Muscle outlines around a bone. Each row: place along the bone, front width, back width.
const FORM = {
  thigh: [[-0.1, 4, 5.5], [0.06, 7, 8], [0.3, 7.9, 7.2], [0.62, 6.2, 5], [0.86, 4.7, 3.9], [1.02, 4.4, 3.6], [1.12, 2.2, 2]],
  shin: [[-0.1, 2.6, 1.8], [0.02, 4.4, 3.5], [0.16, 3.9, 5.2], [0.34, 3.5, 6], [0.56, 2.9, 4.2], [0.8, 2, 2.2], [1, 2, 2.1], [1.06, 1.5, 1.6]],
  upper: [[-0.14, 3, 3], [0.04, 5, 5], [0.3, 5, 4.8], [0.62, 4.1, 3.5], [0.9, 3, 3.1], [1.06, 2, 2.4]],
  fore: [[-0.1, 1.8, 2.2], [0.05, 3, 3.3], [0.26, 3.9, 3.3], [0.6, 2.8, 2.4], [0.95, 1.8, 1.8], [1.05, 1.4, 1.4]],
  torso: [[-0.1, 2.4, 3], [0.02, 6, 7.5], [0.14, 9.5, 9.6], [0.32, 10.6, 9.4], [0.55, 7.6, 7], [0.74, 6.6, 6.2], [0.9, 7.2, 7.8], [1.03, 6.4, 7.6], [1.12, 3, 4]],
}
export function bone(a, b, form, k = 1) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  const n = [u[1], -u[0]]
  const at = (t, w) => [a[0] + u[0] * t * l + n[0] * w * k, a[1] + u[1] * t * l + n[1] * w * k]
  return curve([...form.map(([t, f]) => at(t, f)), ...[...form].reverse().map(([t, , b2]) => at(t, -b2))], true, 5)
}
const local = (o, deg, pts, s = 1) => pts.map((p) => { const q = rot([p[0] * s, p[1] * s], deg); return [o[0] + q[0], o[1] + q[1]] })
const FOOT = [[-2.4, -2.6], [-4, 0.4], [-4.4, 2.6], [-2.6, 4], [3, 3.2], [8, 4.2], [12.6, 4.3], [14, 3], [12, 1.6], [7, -0.6], [2.6, -3]]
const HAND = [[-1.6, -1.7], [2, -2.4], [4, -3.6], [5.2, -3], [4.4, -1.6], [8.4, -1], [9.4, 0.2], [8, 1.6], [3.4, 2.3], [-1.4, 1.7]]
const FIST = [[-1.6, -1.8], [1.4, -3], [4.4, -2.8], [5.6, -0.6], [5, 2], [2, 3], [-1.4, 1.8]]
export const FACE = [[-1, 7], [-5, 5], [-7.6, 1], [-8, -3.4], [-5.6, -7.4], [-1, -9], [3, -8.2], [5.4, -5.8], [6.3, -3], [7.4, -0.6], [9.1, 1.6], [8.7, 2.4], [7, 2.6], [7.6, 3.6], [6.8, 4.2], [7.4, 5], [6.6, 5.8], [6.6, 7.4], [5, 8.6], [2.4, 8.2]]
export const HAIR = [[5.4, -5.8], [3, -8.4], [-1, -9.4], [-5.8, -7.8], [-8.6, -3.4], [-8.4, 1.4], [-8, 5], [-5, 6.4], [-3.4, 3.6], [-2.4, 0.4], [0.4, -0.8], [1, -3.6], [3.4, -4.4]]
export function knee(a, b, l1, l2, side) {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const m = Math.min(Math.max(Math.hypot(dx, dy), 1), l1 + l2 - 0.05)
  const an = Math.atan2(dy, dx)
  const k = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + m * m - l2 * l2) / (2 * l1 * m))))
  return [a[0] + l1 * Math.cos(an + side * k), a[1] + l1 * Math.sin(an + side * k)]
}
/**
 * A pose is joints only. Lengths: thigh 25, shin 24, upper arm 17, forearm 15.
 * neck = top of the spine, hip = bottom, head = centre of the head.
 * feet: [ankle, toe angle, knee side]; hands: [wrist, hand angle, elbow side, fist?]
 */
export function athlete(p) {
  const legOf = ([an, ang, side = -1], off) => {
    const h = [p.hip[0] + off, p.hip[1]]
    const k = p.scaleLeg ? knee(h, an, 25, 24, side) : knee(h, an, 25, 24, side)
    return { knee: k, ankle: an, hip: h, thigh: bone(h, k, FORM.thigh), shin: bone(k, an, FORM.shin), foot: curve(local(an, ang, FOOT), true, 5) }
  }
  const armOf = ([w, ang, side = 1, fist], off) => {
    const ax = Math.atan2(p.hip[1] - p.neck[1], p.hip[0] - p.neck[0])
    const s0 = [p.neck[0] + Math.cos(ax) * 5.4 + off * Math.sin(ax), p.neck[1] + Math.sin(ax) * 5.4 - off * Math.cos(ax)]
    const e = knee(s0, w, 17, 15, side)
    return { shoulder: s0, elbow: e, wrist: w, angle: ang, upper: bone(s0, e, FORM.upper), fore: bone(e, w, FORM.fore), hand: curve(local(w, ang, fist ? FIST : HAND), true, 5) }
  }
  const turn = p.turn ?? 0
  const spine = p.bend ? bendTorso(p.neck, p.hip, p.bend) : bone(p.neck, p.hip, FORM.torso)
  const nk = local(p.head, turn, [[-2, 4.6]])[0]
  return {
    farLeg: legOf(p.farFoot, 2), nearLeg: legOf(p.nearFoot, 0), farArm: armOf(p.farHand, 3), nearArm: armOf(p.nearHand, -1),
    torso: spine, neck: bone(mix(p.neck, p.hip, 0.1), nk, [[-0.1, 4, 4], [0.5, 3.7, 3.7], [1.1, 3.3, 3.3]]),
    face: local(p.head, turn, curve(FACE, true, 4)), hair: local(p.head, turn, curve(HAIR, true, 4)),
    onHead: (pts) => local(p.head, turn, pts), p,
  }
}
/** Torso whose spine curves. bend > 0 rounds the back. */
function bendTorso(neck, hip, bend) {
  const l = Math.hypot(hip[0] - neck[0], hip[1] - neck[1])
  const n = [(hip[1] - neck[1]) / l, -(hip[0] - neck[0]) / l]
  const mid = mix(neck, hip, 0.5)
  const c = [mid[0] - n[0] * bend * 2, mid[1] - n[1] * bend * 2]
  const at = (t) => { const u = 1 - t; return [u * u * neck[0] + 2 * u * t * c[0] + t * t * hip[0], u * u * neck[1] + 2 * u * t * c[1] + t * t * hip[1]] }
  const off = (t, w) => {
    const a = at(t - 0.01), b = at(t + 0.01), q = at(t)
    const m = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [q[0] + ((b[1] - a[1]) / m) * w, q[1] - ((b[0] - a[0]) / m) * w]
  }
  return curve([...FORM.torso.map(([t, f]) => off(t, f)), ...[...FORM.torso].reverse().map(([t, , b]) => off(t, -b))], true, 5)
}
export const POSE = {
  push: { hip: [0, 72], neck: [31, 58], head: [43, 51], turn: 12, nearFoot: [[-46, 88], 62, -1], farFoot: [[-41, 88], 62, -1], nearHand: [[34, 92], 8, 1], farHand: [[42, 91], 8, 1] },
  pull: { hip: [0, 52], neck: [1, 21], head: [4, 8], turn: -6, nearFoot: [[-7, 97], 4, -1], farFoot: [[9, 96], 4, -1], nearHand: [[-13, -5], -60, 1, 1], farHand: [[18, -5], -110, -1, 1] },
  squat: { hip: [-17, 70], neck: [-3, 43], head: [5, 31], turn: 4, bend: 2, nearFoot: [[-3, 97], 2, -1], farFoot: [[3, 96], 2, -1], nearHand: [[28, 45], -2, 1], farHand: [[31, 42], -2, 1] },
  sit: { hip: [-8, 90], neck: [-11, 60], head: [-6, 47], turn: 2, bend: 4, nearFoot: [[22, 96], 2, -1], farFoot: [[27, 95], 2, -1], nearHand: [[12, 73], 20, -1], farHand: [[16, 72], 20, -1] },
  lean: { hip: [-2, 91], neck: [-15, 63], head: [-13, 50], turn: -8, nearFoot: [[27, 96], -12, -1], farFoot: [[19, 96], 2, -1], nearHand: [[-29, 93], 160, 1], farHand: [[-24, 93], 160, 1] },
  lunge: { hip: [-2, 60], neck: [1, 30], head: [6, 17], turn: 0, nearFoot: [[21, 96], 2, -1], farFoot: [[-34, 89], 50, -1], nearHand: [[-4, 58], 60, 1], farHand: [[18, 52], 0, 1] },
  walk: { hip: [0, 53], neck: [3, 22], head: [8, 9], turn: 2, nearFoot: [[18, 95], -12, -1], farFoot: [[-18, 91], 38, -1], nearHand: [[-13, 48], 60, 1], farHand: [[23, 40], -20, 1] },
  run: { hip: [0, 55], neck: [8, 25], head: [15, 13], turn: 4, nearFoot: [[27, 88], -8, -1], farFoot: [[-36, 62], 96, -1], nearHand: [[-19, 33], -70, 1], farHand: [[34, 24], -50, 1] },
}
// ---------------------------------------------------------------- page
const font = (() => {
  const f = path.join(HERE, '../../../frontend/node_modules/@fontsource-variable/commissioner/files/commissioner-latin-full-normal.woff2')
  return fs.existsSync(f) ? `@font-face{font-family:Commissioner;font-weight:100 900;src:url(data:font/woff2;base64,${fs.readFileSync(f).toString('base64')}) format('woff2')}` : ''
})()
export const at = (x, y, w, h, cls, html, tag = 'div', more = '') => `<${tag} class="${cls}" style="left:${x}px;top:${y}px;width:${w}px;${h ? `height:${h}px` : ''}" ${more}>${html}</${tag}>`
export const art = (inner, w = 390, h = 844) => `<svg class="bg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${inner}</svg>`
export function page(file, title, css, screens, { commissioner = false, wall = '#ccc' } = {}) {
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1290"><title>Evexia, ${title}</title><style>
${commissioner ? font : ''}
*{box-sizing:border-box;margin:0;padding:0}body{width:1290px;min-height:900px;display:flex;gap:30px;padding:28px 30px;background:${wall};font-size:15px;line-height:1.35}
.screen{position:relative;flex:none;width:390px;height:844px;overflow:hidden}.screen>*{position:absolute}.bg{left:0;top:0;display:block}
h1,h2,h3{font-weight:inherit}button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}input{font:inherit;color:inherit;background:none;border:0}
.r{text-align:right}.c{text-align:center}.row{display:flex;justify-content:space-between;align-items:baseline}ul{list-style:none}.moves li{display:flex;justify-content:space-between}
${css}
</style></head><body>${screens.map(([id, inner]) => `<section class="screen" id="${id}">${inner}</section>`).join('\n')}</body></html>`
  if (/NaN|undefined/.test(html.replace(/base64,[^)]*/g, ''))) console.log('BROKEN NUMBER in', file)
  fs.writeFileSync(path.join(HERE, file), html)
  console.log(file, Math.round(html.length / 1024) + ' KB')
}
export const moves = (c = '') => `<ul class="moves ${c}"><li><span>Push-ups</span><b>3 x 10</b></li><li><span>Pike push-ups</span><b>3 x 8</b></li><li><span>Plank</span><b>3 x 30 sec</b></li></ul>`
export const dayState = (n) => (n === 23 ? 'today' : n % 7 === 3 || n % 7 === 6 ? 'rest' : n > 23 ? 'next' : [4, 15, 22].includes(n) ? 'missed' : 'done')
/** Rounded panel with a hand-made edge, sampled evenly so it never pinches. */
export function panel(x, y, w, h, r = 10, amp = 0.8, seed = 1) {
  const p = []
  const side = (a, b) => { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7)); for (let i = 0; i < n; i++) p.push(mix(a, b, i / n)) }
  const corner = (cx, cy, a0) => { for (let i = 0; i < 5; i++) { const a = ((a0 + (i / 5) * 90) * Math.PI) / 180; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]) } }
  side([x + r, y], [x + w - r, y]); corner(x + w - r, y + r, -90); side([x + w, y + r], [x + w, y + h - r]); corner(x + w - r, y + h - r, 0)
  side([x + w - r, y + h], [x + r, y + h]); corner(x + r, y + h - r, 90); side([x, y + h - r], [x, y + r]); corner(x + r, y + r, 180)
  return rough(p, amp, seed, 6)
}
