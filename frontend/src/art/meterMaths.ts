import { clamp } from './paths'

/** Share of a target from 0 to 1. Bad numbers count as nothing. */
export function fillShare(value: number, target: number) {
  if (!Number.isFinite(value) || !Number.isFinite(target) || target <= 0) return 0
  return clamp(value / target, 0, 1)
}

/** Positions from 0 to 1 when the aim is a zone. The zone always ends before the end of the meter. */
export function aroundScale(value: number, low: number, high: number) {
  const end = high * 1.3
  return { value: fillShare(value, end), from: fillShare(low, end), to: fillShare(high, end) }
}

export type Amount = number | readonly [number, number]

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
export const formatAmount = (n: Amount): string => {
  if (typeof n === 'number') return number.format(Number.isFinite(n) ? n : 0)
  const [low, high] = n.map((x) => formatAmount(x))
  return low === high ? low : `${low} to ${high}`
}
export const middleOf = (n: Amount) => (typeof n === 'number' ? n : (n[0] + n[1]) / 2)
