import { cached, dab, random, round, smooth, specks, streaks, type Point } from './paths'
import { C } from './palette'

/*
 * The wall and the sea are repeating background pictures. The browser draws each one once,
 * which keeps scrolling smooth. Shapes that cross an edge are drawn again on the other side.
 */
const picture = (w: number, h: number, inner: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inner}</svg>`)}")`
const fill = (d: string, colour: string, more = '') => `<path d="${d}" fill="${colour}" ${more}/>`
const line = (d: string, colour: string, width: number, more = '') =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`

function wrapped(w: number, h: number, inner: string) {
  const id = 'a'
  let out = `<g id="${id}">${inner}</g>`
  for (const [x, y] of [[-w, 0], [w, 0], [0, -h], [0, h], [-w, -h], [w, h], [-w, h], [w, -h]]) out += `<use href="#${id}" x="${x}" y="${y}"/>`
  return out
}

export const WALL = { width: 780, height: 844 }
export const SEA = { width: 650, height: 520, edge: 14 }

export const wallTile = cached((seed: number) => {
  const { width: w, height: h } = WALL
  const rr = random(seed)
  let clouds = ''
  for (let i = 0; i < 18; i++) {
    const box = [rr(0, w), rr(0, h), rr(120, 260), rr(50, 130)].map(Math.round)
    clouds += fill(dab(box[0], box[1], box[2], box[3], 22, seed * 10 + i, 46), i % 2 ? C.plasterHi : C.plasterLo, `opacity="${i % 2 ? 0.42 : 0.24}"`)
  }
  const r2 = random(seed + 50)
  let sweeps = ''
  for (let i = 0; i < 64; i++) {
    const r = r2(50, 150)
    sweeps += `M${round(r2(0, w))},${round(r2(0, h))}q${round(r * 0.6)},${round(-r2(6, 30))} ${round(r * 1.4)},${round(r2(-6, 14))}`
  }
  return picture(
    w,
    h,
    `<path d="M0,0H${w}V${h}H0Z" fill="${C.plaster}"/>` +
      wrapped(
        w,
        h,
        clouds +
          line(sweeps, C.plasterHi, 3, 'opacity=".5"') +
          line(sweeps, '#A9BAB6', 0.7, 'opacity=".35" transform="translate(0,2.6)"') +
          fill(specks(0, 0, w, h, 600, seed + 2), '#8FA3A0', 'opacity=".5"'),
      ),
  )
})

export const seaTile = cached((seed: number) => {
  const { width: w, height: h } = SEA
  let waves = ''
  for (let y = 26; y <= h; y += 26) {
    waves += `M-50,${y - 7}`
    for (let i = 0; i < 15; i++) waves += 'q12,-9 25,0t25,0'
  }
  const inner =
    line(streaks(0, 0, w, h, 156, seed + 1), C.seaD, 9, 'opacity=".28"') + line(streaks(0, 0, w, h, 102, seed + 2), C.seaL, 5, 'opacity=".2"')
  return picture(
    w,
    h,
    `<path d="M0,0H${w}V${h}H0Z" fill="${C.sea}"/>${wrapped(w, h, inner)}` +
      line(waves, C.sky, 1.3, 'opacity=".13"') +
      fill(specks(0, 0, w, h, 200, seed + 3, 0.4, 1.1), C.sky, 'opacity=".3"'),
  )
})

/** The uneven top of the sea band. */
export const seaEdge = cached((seed: number) => {
  const { width: w, edge } = SEA
  const rr = random(seed)
  const n = 22
  const heights = Array.from({ length: n }, () => edge / 2 + rr(-3, 3))
  const top: Point[] = []
  for (let i = -2; i <= n + 2; i++) top.push([(i * w) / n, heights[(i + n) % n]])
  return picture(w, edge, fill(`${smooth(top, false)}V${edge + 2}H-80Z`, C.sea))
})
