import { clamp } from './paths'
import { halfWay, poseShape, type Hair, type Pose, type PoseShape } from './poses'

export type DayState = 'done' | 'missed' | 'today' | 'rest' | 'upcoming' | 'expected'
export type When = 'past' | 'today' | 'future'

export interface FriezeDay {
  /** null draws no person, for a day without a plan. */
  pose: Pose | null
  state: DayState
  /** Day name, such as "Wed". */
  label: string
  /** Text next to the day name. The default comes from the state, such as "Missed". */
  note?: string
  /** Needed for a rest day or a done day that is today. The rest is worked out from the states. */
  isToday?: boolean
  hair?: Hair
}

export const STATE_WORDS: Record<DayState, string> = {
  done: 'Done',
  missed: 'Missed',
  today: 'Today',
  rest: 'Rest',
  upcoming: 'Planned',
  expected: 'Usual plan',
}

/** Works out which days are behind us. Rest days take this from the days around them. */
export function whenOf(days: readonly FriezeDay[]): When[] {
  const today = days.findIndex((d) => d.isToday || d.state === 'today')
  if (today >= 0) return days.map((_, i) => (i < today ? 'past' : i === today ? 'today' : 'future'))
  const firstNext = days.findIndex((d) => d.state === 'upcoming' || d.state === 'expected')
  let lastPast = -1
  days.forEach((d, i) => {
    if (d.state === 'done' || d.state === 'missed') lastPast = i
  })
  if (firstNext < 0 && lastPast >= 0) return days.map(() => 'past')
  return days.map((_, i) => (i <= lastPast ? 'past' : 'future'))
}

export type FriezeVariant = 'today' | 'week'

/** H: height. feet: where people stand. room: the most height a person may use. */
const LOOK = {
  today: { H: 206, feet: 156, big: 1.86, small: 1.42, room: 150 },
  week: { H: 158, feet: 137, big: 1.04, small: 1.04, room: 116 },
} as const

export interface Slot {
  x: number
  w: number
  figure: { shape: PoseShape; x: number; scale: number; height: number } | null
}

/** Places everything for a given width in px. Drawing units are px divided by k. */
export function friezeLayout(days: readonly FriezeDay[], variant: FriezeVariant, width: number) {
  const look = LOOK[variant]
  const k = clamp(width / 390, 0.82, 1.5)
  const W = Math.round(width / k)
  const when = whenOf(days)
  const n = Math.max(1, days.length)
  const middle = when.indexOf('today')

  let widths: number[]
  if (variant === 'today' && n === 3) widths = [W * 0.2, W * 0.6, W * 0.2]
  else if (variant === 'week' && n > 1 && middle >= 0) {
    // The other days never get narrower than a finger, so today gives up room on small phones.
    const other = Math.min(W / n, Math.max((W * 47) / 390, 45 / k))
    widths = days.map((_, i) => (i === middle ? W - other * (n - 1) : other))
  } else widths = Array.from({ length: n }, () => W / n)

  let x = 0
  const slots: Slot[] = days.map((day, i) => {
    const w = widths[i]
    const start = x
    x += w
    if (!day.pose) return { x: start, w, figure: null }
    const most = i === middle || (variant === 'today' && n === 3 && i === 1) ? look.big : look.small
    const fit = (shape: PoseShape) => {
      const { box } = poseShape(shape)
      const high = box.bottom - box.top
      return { shape, box, high, scale: Math.min(most, look.room / high, (w * (variant === 'week' ? 0.92 : 0.94)) / (box.right - box.left)) }
    }
    let best = fit(day.pose)
    if (day.pose === 'push' || day.pose === 'core') {
      const narrow = fit(`${day.pose}Narrow`)
      if (best.scale < 0.8 * Math.min(most, 1)) best = narrow
    }
    // Two rest days next to each other should not be the same drawing.
    if (day.pose === 'rest' && (variant === 'today' ? i === 1 : i % 2 === 0)) best = fit('restLean')
    const { shape, box, scale, high } = best
    return { x: start, w, figure: { shape, scale, height: high * scale, x: start + w / 2 - ((box.left + box.right) / 2) * scale } }
  })

  /** Where the stitches stop. All sewn or all bare when every day is past or every day is to come. */
  let edge = -40
  if (middle >= 0) {
    const slot = slots[middle]
    const finished = days[middle].state === 'done' || days[middle].state === 'missed'
    const half = slot.figure ? slot.figure.x + halfWay(slot.figure.shape) * slot.figure.scale : slot.x + slot.w / 2
    edge = finished ? slot.x + slot.w - 5 : half
    if (finished && middle === n - 1) edge = W + 40
  } else {
    const last = when.lastIndexOf('past')
    if (last === n - 1 && days.length) edge = W + 40
    else if (last >= 0) edge = slots[last].x + slots[last].w - 5
  }
  return { ...look, W, k, slots, edge, when }
}
export type FriezeLayout = ReturnType<typeof friezeLayout>

export const wordsFor = (day: FriezeDay) => day.note ?? STATE_WORDS[day.state]
