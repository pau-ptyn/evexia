import { afterEach, describe, expect, test, vi } from 'vitest'
import type { ReadItem } from '../api/types'
import { food, mealItem } from '../test/server'
import { answerHealth, answerSex, asksPregnancy, bodyErrors, healthAnswers, healthErrors, NO_ANSWERS, NO_BODY } from './answers'
import { CONSENT_FACTS } from './consent'
import { joinDate, splitDate, addMonths, today, weekday, weekOf, weekTitle } from './dates'
import { amountOf, editItem, startMeal, toRequest, useDrafts, uuid } from './draft'
import { foodKind } from './foodKind'
import { asksForExercise, asksForWeight } from './health'
import { kcalText, rangeText, readNumber, targetText } from './numbers'
import { fit, shrink } from './photo'
import { clearStart, editStart, firstMissing, loadStart } from './start'
import { MEDIAPIPE_NOTE, MEDIAPIPE_SENDS_USAGE, TERMS, TERMS_TEXT, versionText } from './terms'
import { renderHook } from '@testing-library/react'

afterEach(() => vi.unstubAllGlobals())

describe('dates', () => {
  test('today is the day in Manila, not in UTC', () => {
    expect(today(new Date('2026-12-23T15:59:00Z'))).toBe('2026-12-23')
    expect(today(new Date('2026-12-23T16:01:00Z'))).toBe('2026-12-24')
  })
  test('weeks start on Monday and can cross a year', () => {
    expect(weekday('2026-12-23')).toBe(2)
    expect(weekOf('2027-01-01')[0]).toBe('2026-12-28')
    expect(weekTitle('2026-12-21')).toBe('21 to 27 December')
    expect(weekTitle('2026-12-28')).toBe('28 December to 3 January')
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-03', -3)).toBe('2025-12')
  })
})

describe('numbers', () => {
  test('reads what people type', () => {
    expect(['58', ' 58.5 ', '58,5', '.5', '', '5g', '-3', '1e3'].map(readNumber)).toEqual([58, 58.5, 58.5, 0.5, null, null, null, null])
  })
  test('a comma before three digits is for thousands', () => {
    expect(['1,500', '1,234,567.5', '1500', '58,55', '0,500', '1,50,000'].map(readNumber)).toEqual([1500, 1234567.5, 1500, 58.55, 0.5, null])
  })
  test('ranges with the same ends are one number', () => {
    expect(rangeText([1240, 1380])).toBe('1,240 to 1,380')
    expect(rangeText([46.2, 45.8])).toBe('46')
    expect(kcalText([133, 341])).toBe('130 to 340 kcal')
  })
  test('targets are rounded to tens', () => {
    const t = { kcal: 1204, kcal_low: 1200, kcal_high: 1304 }
    expect(targetText({ ...t, mode: 'lose' } as never)).toBe('1,200 to 1,300 kcal')
    expect(targetText({ ...t, kcal: 2637, mode: 'gain' } as never)).toBe('About 2,640 kcal')
  })
})

describe('health answers', () => {
  const no = { pregnant_or_breastfeeding: false, eating_disorder: false, kidney_disease: false, other_condition: false, doctor_ok: null }
  test('nothing is assumed, and the doctor question is only for conditions', () => {
    expect(Object.keys(healthErrors(NO_ANSWERS, ''))).toHaveLength(5)
    expect(healthErrors(no, 'male')).toEqual({})
    expect(healthErrors({ ...no, kidney_disease: true }, 'male')).toHaveProperty('doctor_ok')
    expect(healthAnswers({ ...no, doctor_ok: true }).doctor_ok).toBe(false)
  })
  test('only women are asked about pregnancy, and it is never assumed for them', () => {
    const man = answerSex(NO_ANSWERS, '', 'male')
    expect(man.pregnant_or_breastfeeding).toBe(false)
    expect(asksPregnancy(man, 'male')).toBe(false)
    const woman = answerSex(man, 'male', 'female')
    expect(asksPregnancy(woman, 'female')).toBe(true)
    expect(healthErrors({ ...no, pregnant_or_breastfeeding: woman.pregnant_or_breastfeeding }, 'female')).toHaveProperty('pregnant_or_breastfeeding')
    expect(answerSex({ ...no, pregnant_or_breastfeeding: true }, 'female', 'female').pregnant_or_breastfeeding).toBe(true)
    expect(asksPregnancy({ ...no, pregnant_or_breastfeeding: true }, 'male')).toBe(true)
  })
  test('a new condition asks about the doctor again', () => {
    const before = { ...no, other_condition: true, doctor_ok: true }
    expect(answerHealth(before, 'kidney_disease', true).doctor_ok).toBeNull()
    expect(answerHealth(before, 'other_condition', true).doctor_ok).toBe(true)
    expect(answerHealth(before, 'eating_disorder', false).doctor_ok).toBe(true)
  })
  test('weight and exercise questions follow the safety rules', () => {
    const ask = (part: object) => {
      const a = healthAnswers({ ...no, ...part })
      return [asksForWeight(a), asksForExercise(a)]
    }
    expect(ask({})).toEqual([true, true])
    expect(ask({ eating_disorder: true })).toEqual([false, true])
    expect(ask({ pregnant_or_breastfeeding: true })).toEqual([false, false])
    expect(ask({ kidney_disease: true, doctor_ok: false })).toEqual([false, false])
    expect(ask({ other_condition: true, doctor_ok: true })).toEqual([true, true])
  })
  test('the goal must go the right way', () => {
    const d = { ...NO_BODY, goal: 'lose' as const, current_kg: '60', goal_kg: '65' }
    expect(bodyErrors(d).goal_kg).toMatch(/less than 60/)
    expect(bodyErrors({ ...d, goal: 'gain', goal_kg: '55' }).goal_kg).toMatch(/more than 60/)
    expect(bodyErrors({ ...d, goal: 'maintain' })).not.toHaveProperty('goal_kg')
  })
})

test('a birth date in three parts must be a real day', () => {
  expect(joinDate({ year: '1998', month: '1', day: '5' })).toBe('1998-01-05')
  expect(joinDate({ year: '2000', month: '2', day: '29' })).toBe('2000-02-29')
  for (const [year, month, day] of [['2001', '2', '29'], ['1998', '4', '31'], ['98', '1', '5'], ['1998', '', '5'], ['1998', '1', ''], ['1998', '1', '0']]) expect(joinDate({ year, month, day })).toBe('')
  expect(splitDate('1998-01-10')).toEqual({ year: '1998', month: '1', day: '10' })
  expect(splitDate('')).toEqual({ year: '', month: '', day: '' })
})

describe('meal draft', () => {
  const read: ReadItem = { read_name: 'rice', grams_low: 105, grams_likely: 160, grams_high: 250, item: mealItem(food(1, 'White rice'), 105, 250), check: true, check_reason: 'x', choices: [] }
  const draft = () => renderHook(useDrafts).result.current.meal!
  test('an untouched amount keeps its range, and a typed one is exact', () => {
    startMeal('photo', [read])
    expect(toRequest(draft())!.items).toEqual([{ food_id: 1, grams_low: 105, grams_high: 250, confirmed: false }])
    editItem(draft().items[0].key, { typed: '180' })
    expect(toRequest(draft())!.items[0]).toMatchObject({ grams_low: 180, grams_high: 180, confirmed: false })
    editItem(draft().items[0].key, { typed: '' })
    expect(amountOf(draft().items[0])).toBeNull()
    expect(toRequest(draft())).toBeNull()
  })
  test('survives a reload with the same client id', () => {
    startMeal('photo', [read])
    expect(JSON.parse(sessionStorage.getItem('evexia-draft')!).meal.clientId).toBe(draft().clientId)
  })
  test('makes valid ids', () => {
    expect(uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})

test('food names get a fitting drawing', () => {
  const kinds = { 'White rice': 'rice', 'Chicken adobo': 'meat', 'Fried egg': 'egg', 'Fried chicken': 'chicken', 'Sinigang na hipon': 'soup', 'Pancit canton': 'noodles', Pandesal: 'bread', 'Mango juice': 'drink', Mango: 'fruit', 'Fried tilapia': 'fish', Pinakbet: 'vegetables', 'Leche flan': 'dessert', blorp: 'other', 'Rice noodles, cooked': 'noodles', 'Egg noodles, cooked': 'noodles', 'Coconut milk': 'drink' }
  expect(Object.fromEntries(Object.keys(kinds).map((k) => [k, foodKind(k)]))).toEqual(kinds)
})

describe('photo', () => {
  test('fits 1600 px and never grows', () => {
    expect(fit(4000, 3000)).toEqual({ width: 1600, height: 1200 })
    expect(fit(3000, 4000)).toEqual({ width: 1200, height: 1600 })
    expect(fit(800, 600)).toEqual({ width: 800, height: 600 })
  })
  test('sends the original when the browser cannot open it', async () => {
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('HEIC')))
    const file = new File(['x'], 'photo.heic')
    expect(await shrink(file)).toBe(file)
  })
})

test('answers of a new person load again from this tab, and broken ones are ignored', () => {
  editStart({ body: { ...NO_BODY, goal: 'gain' } })
  expect(loadStart().body.goal).toBe('gain')
  expect(firstMissing(loadStart())).toBe(2)
  sessionStorage.setItem('evexia-start', '{"health":{"kidney_disease":true}}')
  expect(loadStart().health).toEqual({ ...NO_ANSWERS, kidney_disease: true })
  sessionStorage.setItem('evexia-start', '{oops')
  expect(firstMissing(loadStart())).toBe(1)
  clearStart()
  expect(sessionStorage.getItem('evexia-start')).toBeNull()
})

test('the terms stay short and say their version', () => {
  const words = TERMS_TEXT.flatMap((s) => [s.title, ...s.text]).join(' ').split(/\s+/).length
  expect(words).toBeGreaterThanOrEqual(350)
  expect(words).toBeLessThanOrEqual(800)
  expect(TERMS).toBe('2026-12-24.1')
  expect(versionText).toBe('Version 4, 24 December 2026')
})

test('the terms say what steps and the camera save, and what MediaPipe sends', () => {
  const text = TERMS_TEXT.flatMap((s) => s.text).join(' ')
  expect(text).toContain('We save one total for each day in your account.')
  expect(text).toContain('We never save or send the video or pictures.')
  expect(text).toContain('Only when you press Save')
  expect(text.includes(MEDIAPIPE_NOTE)).toBe(MEDIAPIPE_SENDS_USAGE)
  expect(MEDIAPIPE_NOTE).toContain('Evexia blocks this')
})

test('the terms and the Google question name everything that is sent and stored', () => {
  const text = TERMS_TEXT.flatMap((s) => s.text).join(' ')
  for (const part of [
    'the dish names and meals you type', 'Our server does not store your photos.', 'health and exercise answers', 'how many times a day we read food for you',
    'which messages we sent you', 'average weight, calories, protein and workouts', 'scrambled form of your email and internet address',
    'up to 30 days', 'until you delete it or your account', 'Delete my steps',
  ]) expect(text).toContain(part)
  expect(CONSENT_FACTS[0]).toBe('Your photos, the dish name you add and the food text you type go to Google. Its free Gemini service names the foods.')
  expect(CONSENT_FACTS.at(-1)).toBe('We do not add your name, email, weight or health answers. Our server does not keep your photos.')
})
