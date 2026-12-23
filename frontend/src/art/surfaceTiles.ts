import { C } from './palette'
import { cached, line, random, round, type Point } from './paths'

/*
 * Linen and navy cloth are repeating background pictures. The browser draws each one once,
 * which keeps scrolling smooth. Sizes are multiples of 6, one woven square, so the weave never breaks.
 */
const picture = (w: number, h: number, inner: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inner}</svg>`)}")`

/** Plain weave with some thicker threads. */
function cloth(w: number, h: number, seed: number, ground: string, gap: string, thread: string) {
  const rr = random(seed)
  const on = (n: number) => Math.round(n / 3) * 3 + 1.5
  let thick = ''
  for (let i = 0; i < h / 9; i++) {
    const l = rr(12, 60)
    thick += `M${round(rr(2, w - l - 2))} ${on(rr(0, h - 3))}h${round(l)}`
  }
  let light = ''
  for (let i = 0; i < w / 8; i++) {
    const l = rr(10, 50)
    light += `M${on(rr(0, w - 3))} ${round(rr(2, h - l - 2))}v${round(l)}`
  }
  return (
    `<pattern id="w" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 0H6V6H0Z" fill="${ground}"/>` +
    `<path d="M0 1.5H2.8M3.2 4.5H6" stroke="${thread}" stroke-width="1.9"/><path d="M1.5 3.2V6M4.5 0V2.8" stroke="${thread}" stroke-width="1.7" opacity=".7"/>` +
    `<path d="M0 3H6M0 0H6M3 0V6M0 0V6" stroke="${gap}" stroke-width=".4"/></pattern><path d="M0 0H${w}V${h}H0Z" fill="url(#w)"/>` +
    `<path d="${thick}" stroke="${gap}" stroke-width="1.3" opacity=".55"/><path d="${light}" stroke="${thread}" stroke-width="1.3" opacity=".6"/>`
  )
}

export const WALL = { width: 390, height: 420 }
export const SEA = { width: 390, height: 300, edge: 14 }

export const wallTile = cached((seed: number) => picture(WALL.width, WALL.height, cloth(WALL.width, WALL.height, seed, C.plaster, C.plasterLo, '#FDF8EA')))
export const seaTile = cached((seed: number) => picture(SEA.width, SEA.height, cloth(SEA.width, SEA.height, seed, C.sea, C.seaD, '#273C68')))

/** The turned edge of the navy cloth, sewn down with gold thread. */
export const seaEdge = cached((seed: number) => {
  const { width: w, edge } = SEA
  const rr = random(seed)
  const n = 26
  const heights = Array.from({ length: n }, () => 3 + rr(-0.8, 0.8))
  const top: Point[] = []
  for (let i = 0; i <= n; i++) top.push([(i * w) / n, heights[i % n]])
  return picture(
    w,
    edge,
    `<path d="${line(top, false)}V${edge + 2}H0Z" fill="${C.sea}"/><path d="M0 9.5H${w}" stroke="${C.ochre}" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="6 3.75"/>`,
  )
})
