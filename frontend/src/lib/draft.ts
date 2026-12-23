import { useSyncExternalStore } from 'react'
import type { Food, MealItem, Method, NewMeal, ReadItem } from '../api/types'
import { today } from './dates'
import { readNumber } from './numbers'

/** One food on the "Check your meal" screen. */
export interface DraftItem {
  key: string
  /** What was read, such as "chicken adobo". Empty for a food chosen by hand. */
  readName: string
  food: Food | null
  /** The range that was read. Used until the person types an amount. */
  low: number
  high: number
  likely: number
  /** Grams typed by the person, as text so half-typed numbers are kept. */
  typed: string | null
  /** Marked "please check". */
  check: boolean
  reason: string | null
  confirmed: boolean
  choices: Food[]
  /** Numbers that came with the read, so they do not need another request. */
  known: MealItem | null
}

export interface MealDraft {
  /** Made once for each meal, so a second tap or a retry cannot save it twice. */
  clientId: string
  date: string
  method: Method
  items: DraftItem[]
}

interface Drafts {
  meal: MealDraft | null
  /** Text in "Type a meal". Kept when the request fails. */
  text: string
}

const KEY = 'evexia-draft'
const EMPTY: Drafts = { meal: null, text: '' }

/** Phones can close the page while the camera is open, so drafts live in this tab's storage. */
function load(): Drafts {
  try {
    return { ...EMPTY, ...JSON.parse(sessionStorage.getItem(KEY) ?? '{}') }
  } catch {
    return EMPTY
  }
}

let drafts = load()
const watchers = new Set<() => void>()

function set(next: Drafts) {
  drafts = next
  try {
    if (next === EMPTY) sessionStorage.removeItem(KEY)
    else sessionStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Storage can be full or blocked. The draft still works until the page closes.
  }
  watchers.forEach((tell) => tell())
}

const watch = (tell: () => void) => {
  watchers.add(tell)
  return () => watchers.delete(tell)
}
export const useDrafts = () => useSyncExternalStore(watch, () => drafts)

/** Works without HTTPS too, where crypto.randomUUID is missing. */
export function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const hex = Array.from(b, (n) => n.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

const fromRead = (r: ReadItem): DraftItem => ({
  key: uuid(),
  readName: r.read_name,
  food: r.item?.food ?? null,
  low: r.grams_low,
  high: r.grams_high,
  likely: r.grams_likely,
  typed: null,
  check: r.check,
  reason: r.check_reason,
  confirmed: !r.check,
  choices: r.choices,
  known: r.item,
})

const fromFood = (food: Food): DraftItem => {
  const grams = food.portions[0]?.grams ?? 100
  return { key: uuid(), readName: '', food, low: grams, high: grams, likely: grams, typed: String(grams), check: false, reason: null, confirmed: true, choices: [], known: null }
}

export const startMeal = (method: Method, read: ReadItem[] = []) => set({ ...drafts, meal: { clientId: uuid(), date: today(), method, items: read.map(fromRead) } })
export const setText = (text: string) => set({ ...drafts, text })
export const clearDraft = () => set(EMPTY)

const change = (items: (old: DraftItem[]) => DraftItem[]) => {
  if (drafts.meal) set({ ...drafts, meal: { ...drafts.meal, items: items(drafts.meal.items) } })
}
export const addFood = (food: Food) => change((all) => [...all, fromFood(food)])
export const removeItem = (key: string) => change((all) => all.filter((i) => i.key !== key))
export const editItem = (key: string, part: Partial<DraftItem>) => change((all) => all.map((i) => (i.key === key ? { ...i, ...part } : i)))
/** Choosing a food by hand settles any doubt about it. */
export const chooseFood = (key: string, food: Food) => editItem(key, { food, known: null, check: false, reason: null, confirmed: true })

/** The grams to send, or null when the typed text is not a usable amount. */
export function amountOf(item: DraftItem): { low: number; high: number } | null {
  if (item.typed === null) return { low: item.low, high: item.high }
  const grams = readNumber(item.typed)
  return grams !== null && grams > 0 && grams <= 5000 ? { low: grams, high: grams } : null
}

/** The request for this meal, or null when a food or amount is still missing. */
export function toRequest(meal: MealDraft): NewMeal | null {
  const items = []
  for (const i of meal.items) {
    const grams = amountOf(i)
    if (!i.food || !grams) return null
    items.push({ food_id: i.food.id, grams_low: grams.low, grams_high: grams.high, confirmed: i.confirmed })
  }
  return items.length ? { client_id: meal.clientId, date: meal.date, method: meal.method, items } : null
}
