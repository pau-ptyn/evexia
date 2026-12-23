import type { Range, Target } from '../api/types'

const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const oneDigit = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })

export const count = (n: number) => whole.format(n)
/** Targets are estimates too, so 2,637 is shown as 2,640. The lowest safe amounts are whole tens and never become lower. */
export const tens = (n: number) => Math.round(n / 10) * 10
export const kg = (n: number) => n.toFixed(1)

/** "240 to 280", or one number when both ends look the same. Calories are rounded to 10: they are estimates. */
export function rangeText([low, high]: Range, step = 1) {
  const [a, b] = [low, high].map((n) => whole.format(Math.round(n / step) * step))
  return a === b ? a : `${a} to ${b}`
}
/** One way to say a daily target: a number to reach, or a range to stay in. */
export const targetText = (t: Target) => (t.mode === 'gain' ? `About ${count(tens(t.kcal))} kcal` : `${rangeText([t.kcal_low, t.kcal_high], 10)} kcal`)
export const kcalText = (range: Range) => `${rangeText(range, 10)} kcal`
export const gramsText = (n: number) => oneDigit.format(n)

export const addRanges = (all: Range[]): Range => all.reduce<Range>((sum, r) => [sum[0] + r[0], sum[1] + r[1]], [0, 0])

/** Reads "58", "58.5", "58,5" or "1,500". Anything else is null. */
export function readNumber(text: string): number | null {
  const typed = text.trim()
  const clean = /^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(typed) ? typed.replaceAll(',', '') : typed.replace(',', '.')
  return /^\d+(\.\d+)?$/.test(clean) || /^\.\d+$/.test(clean) ? Number(clean) : null
}
