import { afterEach, describe, expect, test, vi } from 'vitest'
import type { ReadItem } from '../api/types'
import { food, mealItem } from '../test/server'
import { answerHealth, bodyErrors, healthAnswers, healthErrors, NO_ANSWERS, NO_BODY } from './answers'
import { addMonths, today, weekday, weekOf, weekTitle } from './dates'
import { amountOf, editItem, startMeal, toRequest, useDrafts, uuid } from './draft'
import { foodKind } from './foodKind'
import { asksForExercise, asksForWeight } from './health'
import { kcalText, rangeText, readNumber, targetText } from './numbers'
import { fit, shrink } from './photo'
import { clearStart, editStart, firstMissing, loadStart } from './start'
import { TERMS, TERMS_TEXT, versionText } from './terms'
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
  test('ranges with the same ends are one number', () => {
    expect(rangeText([1240, 1380])).toBe('1,240 to 1,380')
    expect(rangeText([46.2, 45.8])).toBe('46')
    expect(kcalText([133, 341])).toBe('130 to 340 kcal')
  })
  test('targets are rounded to tens', () => {
    const t = { kcal: 1204, kcal_low: 1200, kcal_high: 1304 }
    expect(targetText({ ...t, mode: 'lose' } as never)).toBe('Around 1,200 to 1,300 kcal')
    expect(targetText({ ...t, kcal: 2637, mode: 'gain' } as never)).toBe('About 2,640 kcal')
  })
})

describe('health answers', () => {
  const no = { pregnant_or_breastfeeding: false, eating_disorder: false, kidney_disease: false, other_condition: false, doctor_ok: null }
  test('nothing is assumed, and the doctor question is only for conditions', () => {
    expect(Object.keys(healthErrors(NO_ANSWERS))).toHaveLength(4)
    expect(healthErrors(no)).toEqual({})
    expect(healthErrors({ ...no, kidney_disease: true })).toHaveProperty('doctor_ok')
    expect(healthAnswers({ ...no, doctor_ok: true }).doctor_ok).toBe(false)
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
  expect(TERMS_TEXT.flatMap((s) => s.text).join(' ')).toContain('scrambled form of your internet address for a short time')
  expect(words).toBeLessThanOrEqual(450)
  expect(TERMS).toBe('2026-12-23')
  expect(versionText).toBe('Version 23 December 2026')
})
