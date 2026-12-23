import { cached, random, round, smooth, type Point } from './paths'

export const FOOD_KINDS = ['rice', 'meat', 'chicken', 'fish', 'egg', 'vegetables', 'noodles', 'soup', 'bread', 'fruit', 'drink', 'dessert', 'other'] as const
export type FoodKind = (typeof FOOD_KINDS)[number]

/** Wobbly round shape. */
export const blob = cached((cx: number, cy: number, rx: number, ry: number, points: number, low: number, high: number, seed: number) => {
  const rr = random(seed)
  const p: Point[] = []
  for (let i = 0; i < points; i++) {
    const a = (i / points) * 6.283
    const k = rr(low, high)
    p.push([cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)])
  }
  return smooth(p)
})

export const riceGrains = cached((cx: number, cy: number, r: number, seed: number) => {
  const rr = random(seed)
  let light = ''
  let dark = ''
  for (let i = 0; i < Math.round(r * 2); i++) {
    const a = rr(0, 6.28)
    const q = Math.sqrt(rr(0, 1)) * r * 0.84
    const t = rr(0, 3.14)
    const l = Math.min(3, r * 0.1)
    const grain = `M${round(cx + q * Math.cos(a))},${round(cy + q * 0.84 * Math.sin(a))}l${round(l * Math.cos(t))},${round(l * Math.sin(t))}`
    if (i % 2) light += grain
    else dark += grain
  }
  return { light, dark }
})

/** Ring of a plate, drawn by hand. */
export const plateRing = cached((cx: number, cy: number, r: number, seed: number) => {
  const rr = random(seed)
  const p: Point[] = []
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * 6.283
    p.push([cx + (r + rr(-1.2, 1.2)) * Math.cos(a), cy + (r + rr(-1.2, 1.2)) * Math.sin(a)])
  }
  return smooth(p)
})
