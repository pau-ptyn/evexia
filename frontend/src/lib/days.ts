import type { Day, PlanItem } from '../api/types'
import type { FriezeDay } from '../art'
import { shortDay } from './dates'

/** "Push day at home" becomes "Push", which fits under a small figure. */
function shortTitle(title: string) {
  if (title.startsWith('Leg')) return 'Legs'
  return title.split(' ')[0]
}

export function friezeDay(day: Day, now: string, noPlan = 'None'): FriezeDay {
  const isToday = day.date === now
  const label = shortDay(day.date)
  if (!day.state) return { label, pose: null, state: day.date < now ? 'rest' : 'expected', note: noPlan, isToday }
  const coming = day.state === 'upcoming' || (day.state === 'expected' && !isToday)
  const note = isToday && day.state !== 'done' ? 'Today' : coming ? shortTitle(day.title) : undefined
  return { label, pose: day.pose, state: day.state, note, isToday }
}

/** "3 x 10", "3 x 30 sec" or "15 min" */
export function amountText({ sets, reps, seconds, minutes }: PlanItem) {
  if (minutes) return `${minutes} min`
  const one = seconds ? `${seconds} sec` : `${reps}`
  return sets && sets > 1 ? `${sets} x ${one}` : seconds ? one : `${one} times`
}

export const titleWithTime = (day: Day) => (day.minutes ? `${day.title}, ${day.minutes} min` : day.title)

const WORDS = { done: 'done', missed: 'missed', today: 'to do today', rest: 'rest day', upcoming: 'planned', expected: 'usual plan' }
export const stateText = (day: Day) => (day.state ? WORDS[day.state] : 'no plan')
