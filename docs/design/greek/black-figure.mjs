// Athenian black-figure painting: black shapes, then lines cut with a sharp tool so the clay shows.
import { G, P, S, bone, brush, curve, d, ellipse, mix, rough, athlete, POSE } from './lib.mjs'
export const VASE = { glaze: '#1c1411', clay: '#d2703a', cream: '#f3e6cc', red: '#8a2a1e', wash: '#b4562a' }
const cut = (cp, colour, w = 0.8) => P(brush(cp, [0.15, w, w * 0.8, 0.1], { steps: 6 }), colour)
/** Points along a limb: t along the bone, w to the front. */
const on = (a, b) => (t, w) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return [a[0] + u[0] * t * l + u[1] * w, a[1] + u[1] * t * l - u[0] * w] }
export function vaseFigure(name, { hair = 'short', c = VASE, line = 1, detail = 2, seed = 3, extra = '' , back = ''} = {}) {
  const pose = typeof name === 'string' ? POSE[name] : name
  const a = athlete(pose)
  const g = c.glaze
  const sh = (pts, i) => P(rough(pts, 0.22, seed + i, 8), g, `stroke="${c.clay}" stroke-width="${0.95 * line}" stroke-linejoin="round"`)
  const leg = (l, i, near) => {
    const t = on(l.hip, l.knee), s = on(l.knee, l.ankle)
    return sh(l.foot, i) + sh(l.shin, i + 1) + sh(l.thigh, i + 2) + (near && detail > 1 ? cut([t(0.34, 3.6), t(0.6, 3), t(0.84, 0.8)], c.clay, line) + cut([t(0.92, 3), t(1.03, 1), t(1.0, -2)], c.clay, line) + cut([s(0.2, -2.2), s(0.42, -2.6), s(0.66, -0.6)], c.clay, line) + cut([s(0.92, 1), s(0.99, -0.6)], c.clay, line * 0.8) : '')
  }
  const arm = (m, i, near) => {
    const u = on(m.shoulder, m.elbow), f = on(m.elbow, m.wrist)
    return sh(m.hand, i) + sh(m.fore, i + 1) + sh(m.upper, i + 2) + (near && detail > 1 ? cut([u(0.3, 2.4), u(0.55, 1.2), u(0.78, 1.6)], c.clay, line * 0.9) + cut([f(0.12, -1), f(0.4, 0.4), f(0.62, 0.2)], c.clay, line * 0.8) : '')
  }
  // cloth round the hips, with a cut hem and added red
  const T = on(pose.neck, pose.hip)
  const nl = a.nearLeg, th = on(nl.hip, nl.knee)
  const cloth = curve([T(0.78, 7.4), T(0.86, 0), T(0.78, -7), T(1, -9), th(0.18, -8.6), th(0.5, -7), th(0.56, 0), th(0.5, 8), th(0.14, 8.2)], true, 5)
  const hem = [th(0.45, -7), th(0.5, 0), th(0.44, 8)]
  const H = a.onHead
  const bun = hair === 'bun' ? sh(H(curve([[-7, -5.6], [-9.6, -9.6], [-14, -8.8], [-15, -4.8], [-12, -2], [-8, -2.4]])), 40) + cut(H([[-9, -7], [-12, -6.4], [-13, -4]]), c.clay, line * 0.8) : ''
  const locks = detail > 1 ? [[-4.6, 0], [-1.6, -2], [1.4, -4.4]].map(([x, y]) => cut(H([[x, y], [x - 2.2, y - 2.6], [x - 1.4, y - 5]]), c.clay, line * 0.7)).join('') : ''
  const head = sh(a.neck, 30) + P(rough(a.face, 0.12, seed, 9), g, `stroke="${c.clay}" stroke-width="${0.9 * line}"`) + bun + P(a.hair, g, `stroke="${c.clay}" stroke-width="${0.9 * line}"`) +
    P(brush(H([[-8.6, -2.6], [-4.4, -5.4], [0.6, -6.2], [5.2, -6.2]]), [1.2, 1.9, 1.8, 1.2]), c.red, `stroke="${c.clay}" stroke-width="${0.4 * line}"`) + locks +
    P(curve(H([[2.2, -1.4], [4, -2.6], [6, -1.6], [4.2, -0.7]])), c.clay) + `<circle cx="${H([[4.3, -1.6]])[0][0]}" cy="${H([[4.3, -1.6]])[0][1]}" r=".8" fill="${g}"/>` + cut(H([[1.8, -3.4], [4, -4.4], [6, -3.6]]), c.clay, line * 0.7) + cut(H([[5.2, 4.3], [6.4, 4.1], [7.4, 4.2]]), c.clay, line * 0.7) + cut(H([[-2, 1], [-3, 2.4], [-1.8, 3.4]]), c.clay, line * 0.7)
  const body = sh(a.torso, 20) + (detail > 1 ? cut([T(0.2, 8), T(0.36, 5.4), T(0.4, -0.5)], c.clay, line) + cut([T(0.44, 4.4), T(0.6, 3.4), T(0.74, 3.8)], c.clay, line * 0.8) + cut([T(0.5, -1), T(0.62, -3.6), T(0.72, -3)], c.clay, line * 0.8) : '')
  return G(back + arm(a.farArm, 1) + leg(a.farLeg, 5) + head + body + leg(nl, 9, true) + P(rough(cloth, 0.3, seed + 7), c.red, `stroke="${c.clay}" stroke-width="${0.9 * line}"`) + (detail > 1 ? P(brush(hem, [0.9, 1.2, 0.9]), c.cream) + [0.12, 0.3, 0.5, 0.7, 0.88].map((k) => { const q = on(mix(T(0.86, 7), T(0.86, -7), k), mix(hem[2], hem[0], k)); return cut([q(0.05, 0), q(0.45, 0.6), q(0.86, 0)], c.clay, line * 0.7) }).join('') : '') + arm(a.nearArm, 13, true) + (typeof extra === 'function' ? extra(a) : extra))
}
