/** Dates are "YYYY-MM-DD" text and always mean a day in Manila, whatever the phone's own time zone is. */

const MANILA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' })

export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const LONG_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export const today = (now = new Date()) => {
  const part = Object.fromEntries(MANILA.formatToParts(now).map((p) => [p.type, p.value]))
  return `${part.year}-${part.month}-${part.day}`
}

const parse = (date: string) => new Date(`${date}T00:00:00Z`)
const text = (d: Date) => d.toISOString().slice(0, 10)

export function addDays(date: string, days: number) {
  const d = parse(date)
  d.setUTCDate(d.getUTCDate() + days)
  return text(d)
}

/** 0 is Monday. */
export const weekday = (date: string) => (parse(date).getUTCDay() + 6) % 7
export const mondayOf = (date: string) => addDays(date, -weekday(date))
export const weekOf = (date: string) => DAY_NAMES.map((_, i) => addDays(mondayOf(date), i))
export const monthOf = (date: string) => date.slice(0, 7)

export function addMonths(month: string, count: number) {
  const d = parse(`${month}-01`)
  d.setUTCMonth(d.getUTCMonth() + count)
  return text(d).slice(0, 7)
}

const dayNumber = (date: string) => Number(date.slice(8))
const monthName = (date: string) => MONTHS[Number(date.slice(5, 7)) - 1]

export const shortDay = (date: string) => DAY_NAMES[weekday(date)]
/** "Wednesday 23 December" */
export const longDate = (date: string) => `${LONG_DAYS[weekday(date)]} ${dayNumber(date)} ${monthName(date)}`
/** The chosen day in words, because phones show month or day first. The year only when it is not this one. */
export const dayInWords = (date: string) => (!date ? undefined : date.slice(0, 4) === today().slice(0, 4) ? longDate(date) : `${longDate(date)} ${Number(date.slice(0, 4))}`)
/** For a date that is filled in as three parts. The month and day have no zero in front. */
export function splitDate(date: string) {
  const [year = '', month = '', day = ''] = date.split('-')
  return { year, month: month.replace(/^0/, ''), day: day.replace(/^0/, '') }
}
/** Empty when the parts are not a real day, such as 31 February. */
export function joinDate({ year, month, day }: ReturnType<typeof splitDate>) {
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || Number.isNaN(parse(date).getTime())) return ''
  return text(parse(date)) === date ? date : ''
}
/** "23 December" */
export const dayAndMonth = (date: string) => `${dayNumber(date)} ${monthName(date)}`
/** "23 Dec" */
export const shortDate = (date: string) => `${dayNumber(date)} ${monthName(date).slice(0, 3)}`
/** "December 2026" */
export const monthTitle = (month: string) => `${monthName(`${month}-01`)} ${month.slice(0, 4)}`

/** "21 to 27 December" or "28 December to 3 January" */
export function weekTitle(monday: string) {
  const sunday = addDays(monday, 6)
  const from = monthOf(monday) === monthOf(sunday) ? `${dayNumber(monday)}` : dayAndMonth(monday)
  return `${from} to ${dayAndMonth(sunday)}`
}
