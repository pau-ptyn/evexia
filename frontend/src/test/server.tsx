import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { vi } from 'vitest'
import { newQueryClient } from '../api/queries'
import type { Access, Day, Food, MealItem, Profile, ProfilePage, Target, User } from '../api/types'
import { Pages } from '../App'
import { addDays, monthOf, today, weekday } from '../lib/dates'
import type { RewardsPage } from '../lib/rewards'

export const USER: User = { id: 'u1', email: 'ana@example.com', is_demo: false, has_profile: true, ai_consent: true, terms_ok: true }
export const ALL: Access = { calories: true, food_log: true, weight: true, plan: true, protein: true, activity: true }
export const PROFILE: Profile = {
  goal: 'gain', current_kg: 58, goal_kg: 64, height_cm: 170, birth_date: '1998-01-01', sex: 'male', activity: 'light', place: 'home', days_per_week: 4,
  level: 'beginner', pregnant_or_breastfeeding: false, eating_disorder: false, kidney_disease: false, other_condition: false, doctor_ok: false,
}
export const TARGET: Target = { starts_on: '2026-12-01', mode: 'gain', kcal: 2637, kcal_low: 2537, kcal_high: 2737, maintenance_kcal: 2337, protein_g: 93, reason: 'This is about 300 kcal a day above what we estimate keeps your weight steady.' }
export const page = (part: Partial<ProfilePage> = {}): ProfilePage => ({ profile: PROFILE, access: ALL, target: TARGET, message: null, ...part })
export const NOTHING: Access = { calories: false, food_log: false, weight: false, plan: false, protein: false, activity: false }

export const food = (id: number, name: string, kcal = 130): Food => ({ id, name, source_label: 'USDA', kcal_100g: kcal, portions: [{ label: '1 cup', grams: 158 }] })
export const mealItem = (f: Food, low: number, high: number): MealItem => ({
  food: f, grams_low: low, grams_high: high, kcal: [(low * f.kcal_100g) / 100, (high * f.kcal_100g) / 100], protein: [low / 20, high / 20], carbs: [0, 0], fat: [0, 0],
})

/** A new person: no points, no badges, no requests. */
export const rewards = (part: Partial<RewardsPage> = {}): RewardsPage => ({
  points: { earned: 0, spent: 0, available: 0, today: { steps: 0, exercise: 0, total: 0 }, week: { total: 0 } },
  rules: { steps_per_point: 1000, reps_per_point: 5, seconds_per_point: 15, steps_max: 8, exercise_max: 12, day_max: 20, week_max: 100 },
  badges: [
    { id: 'first_check', name: 'First stitch', text: 'Save your first camera check', have: 0, need: 1, earned_on: null },
    { id: 'squats_100', name: 'Strong legs', text: '100 squats in all', have: 0, need: 100, earned_on: null },
    { id: 'push_ups_100', name: 'Strong arms', text: '100 push-ups in all', have: 0, need: 100, earned_on: null },
    { id: 'plank_60', name: 'Steady ship', text: 'Hold one plank for 1 minute', have: 0, need: 60, earned_on: null },
    { id: 'steps_5000', name: 'Good walk', text: '5,000 steps in one day', have: 0, need: 5000, earned_on: null },
    { id: 'steps_100000', name: 'Long road', text: '100,000 steps in all', have: 0, need: 100_000, earned_on: null },
    { id: 'active_10', name: 'Ten good days', text: '10 days with a point', have: 0, need: 10, earned_on: null },
    { id: 'points_500', name: 'Full cloth', text: '500 points in all', have: 0, need: 500, earned_on: null },
  ],
  rewards: [{ pesos: 50, points: 500, enough: false }, { pesos: 100, points: 1000, enough: false }, { pesos: 200, points: 2000, enough: false }],
  can_request: true, why_not: null, requests: [], ...part,
})

/** Workouts on Monday to Friday, rest on the weekend. */
export function month(name: string, now = today()): Day[] {
  const days: Day[] = []
  for (let d = `${name}-01`; monthOf(d) === name; d = addDays(d, 1)) {
    const rest = weekday(d) > 4
    const later = d > addDays(now, 6 - weekday(now))
    days.push({
      date: d, state: rest ? 'rest' : d < now ? 'missed' : d === now ? 'today' : later ? 'expected' : 'upcoming', title: rest ? 'Rest day' : 'Push day at home', minutes: rest ? 0 : 25,
      pose: rest ? 'rest' : 'push', items: rest || later ? [] : [{ name: 'Push-up', sets: 3, reps: 10, seconds: null, minutes: null, pose: 'push', steps: ['Lower your chest.'] }],
    })
  }
  return days
}

export type Answer = unknown | ((body: never, url: URL) => unknown)
export class Failure {
  readonly status: number
  readonly body: unknown
  constructor(status: number, code: string, message = 'Something is wrong.', more = {}) {
    this.status = status
    this.body = { error: { code, message, ...more } }
  }
}
export interface Call { method: string; path: string; body: any }

/** A week without steps or exercise checks. */
const quietWeek = (monday: string) => ({ days: Array.from({ length: 7 }, (_, n) => ({ date: addDays(monday, n), steps: null, checks: [] })) })

/** Answers requests from a table such as { 'GET /profile': page() }. A function gets the sent body. */
export function serve(answers: Record<string, Answer> = {}) {
  const table: Record<string, Answer> = {
    'GET /auth/me': { user: USER },
    'GET /profile': page(),
    'GET /meals': { meals: [], total: { kcal: [0, 0], protein: [0, 0], carbs: [0, 0], fat: [0, 0] } },
    'GET /calendar': (_: never, url: URL) => ({ days: month(url.searchParams.get('month')!) }),
    'GET /progress': { week: { done: 1, planned: 4, cardio_minutes: 20, strength_days: 1 }, reports: [] },
    'GET /weigh-ins': { items: [], weekly: [] },
    'GET /rewards': rewards(),
    'GET /telegram': { linked: false, available: false },
    ...answers,
  }
  const calls: Call[] = []
  const fetch = vi.fn(async (path: string, init: RequestInit = {}) => {
    const url = new URL(path, 'http://localhost')
    const key = `${init.method ?? 'GET'} ${url.pathname.replace('/api', '')}`
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body
    calls.push({ method: init.method ?? 'GET', path: url.pathname.replace('/api', ''), body })
    let answer = table[key] ?? (key.startsWith('GET /activity/week/') ? quietWeek(key.slice(-10)) : undefined)
    if (typeof answer === 'function') answer = await answer(body as never, url)
    if (answer === 'offline') throw new TypeError('Failed to fetch')
    if (answer instanceof Failure) return new Response(JSON.stringify(answer.body), { status: answer.status })
    if (answer === undefined) return new Response(null, { status: key.startsWith('GET') ? 404 : 204 })
    return new Response(JSON.stringify(answer))
  })
  vi.stubGlobal('fetch', fetch)
  return { calls, sent: (key: string) => calls.filter((c) => `${c.method} ${c.path}` === key).map((c) => c.body), set: (key: string, answer: Answer) => void (table[key] = answer) }
}

// oxlint-disable-next-line react/only-export-components -- test helper, never hot reloaded
function Where() {
  const { pathname, hash } = useLocation()
  return <output data-testid="where">{pathname + hash}</output>
}

/** The whole app at one address. */
export function open(path: string) {
  render(
    <QueryClientProvider client={newQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Pages />
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}
