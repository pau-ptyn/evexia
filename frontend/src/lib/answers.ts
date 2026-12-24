/** What a person has filled in so far, what is wrong with it, and what to send. */
import type { Profile } from '../api/types'
import { today } from './dates'
import type { Errors } from './formErrors'
import type { HealthAnswers } from './health'
import { readNumber } from './numbers'

/** null means not answered yet. Nothing is ever assumed to be "no". */
export type HealthDraft = { [K in keyof HealthAnswers]: boolean | null }
export const NO_ANSWERS: HealthDraft = { pregnant_or_breastfeeding: null, eating_disorder: null, kidney_disease: null, other_condition: null, doctor_ok: null }
export const HEALTH_FIELDS = ['sex', ...Object.keys(NO_ANSWERS)]

export const healthFrom = (p: Profile): HealthDraft => ({
  pregnant_or_breastfeeding: p.pregnant_or_breastfeeding,
  eating_disorder: p.eating_disorder,
  kidney_disease: p.kidney_disease,
  other_condition: p.other_condition,
  doctor_ok: p.doctor_ok,
})

export const asksDoctor = (d: HealthDraft) => Boolean(d.kidney_disease || d.other_condition)

/** A doctor's yes was for the conditions at that time, so a new condition asks again. */
export function answerHealth(d: HealthDraft, name: keyof HealthDraft, answer: boolean): HealthDraft {
  const added = answer && !d[name] && (name === 'kidney_disease' || name === 'other_condition')
  return { ...d, [name]: answer, ...(added && { doctor_ok: null }) }
}

type Sex = Profile['sex'] | ''
/** Only women are asked about pregnancy. Someone who changes to female is asked, so it is never assumed to be "no". */
export function answerSex(d: HealthDraft, before: Sex, sex: Sex): HealthDraft {
  if (sex === before) return d
  return { ...d, pregnant_or_breastfeeding: sex === 'male' ? false : null }
}
/** An old "yes" stays visible for everyone, because it hides the target and must be possible to change. */
export const asksPregnancy = (d: HealthDraft, sex: Sex) => sex === 'female' || d.pregnant_or_breastfeeding === true

export function healthErrors(d: HealthDraft, sex: Sex): Errors {
  const errors: Errors = sex ? {} : { sex: 'Choose one.' }
  for (const [name, value] of Object.entries(d)) {
    if (value === null && (name !== 'doctor_ok' || asksDoctor(d))) errors[name] = 'Choose yes or no.'
  }
  return errors
}

/** Only call this when healthErrors is empty. */
export const healthAnswers = (d: HealthDraft): HealthAnswers => ({
  pregnant_or_breastfeeding: d.pregnant_or_breastfeeding === true,
  eating_disorder: d.eating_disorder === true,
  kidney_disease: d.kidney_disease === true,
  other_condition: d.other_condition === true,
  doctor_ok: asksDoctor(d) && d.doctor_ok === true,
})

/** Numbers are kept as typed text, so "58." is not lost while typing. */
export interface BodyDraft {
  goal: Profile['goal'] | ''
  current_kg: string
  goal_kg: string
  height_cm: string
  birth_date: string
  sex: Profile['sex'] | ''
  activity: Profile['activity'] | ''
}
export const NO_BODY: BodyDraft = { goal: '', current_kg: '', goal_kg: '', height_cm: '', birth_date: '', sex: '', activity: '' }
/** Sex is not here, because it is asked with the health questions. */
export const BODY_FIELDS = Object.keys(NO_BODY).filter((name) => name !== 'sex')

export const bodyFrom = (p: Profile): BodyDraft => ({
  goal: p.goal,
  current_kg: String(p.current_kg),
  goal_kg: String(p.goal_kg),
  height_cm: String(p.height_cm),
  birth_date: p.birth_date,
  sex: p.sex,
  activity: p.activity,
})

function age(birth: string) {
  const now = today()
  return Number(now.slice(0, 4)) - Number(birth.slice(0, 4)) - (now.slice(5) < birth.slice(5) ? 1 : 0)
}

const between = (text: string, low: number, high: number) => {
  const n = readNumber(text)
  return n !== null && n >= low && n <= high
}

export const isUnder18 = (birth: string) => /^\d{4}-\d\d-\d\d$/.test(birth) && birth >= '1900' && birth <= today() && age(birth) < 18

export function personErrors(d: BodyDraft): Errors {
  const errors: Errors = {}
  if (!/^\d{4}-\d\d-\d\d$/.test(d.birth_date) || d.birth_date < '1900' || d.birth_date > today()) errors.birth_date = 'Enter your date of birth.'
  else if (isUnder18(d.birth_date)) errors.birth_date = 'Evexia is only for adults 18 and older.'
  return errors
}

export function bodyErrors(d: BodyDraft): Errors {
  const errors: Errors = {}
  if (!d.goal) errors.goal = 'Choose a goal.'
  if (!between(d.current_kg, 20.1, 399.9)) errors.current_kg = 'Enter your weight in kg, such as 58.5.'
  if (d.goal !== 'maintain') {
    const [now, goal] = [readNumber(d.current_kg), readNumber(d.goal_kg)]
    if (!between(d.goal_kg, 20.1, 399.9)) errors.goal_kg = 'Enter a goal weight in kg.'
    else if (now && goal && d.goal === 'gain' && goal <= now) errors.goal_kg = `To gain weight, enter more than ${now} kg.`
    else if (now && goal && d.goal === 'lose' && goal >= now) errors.goal_kg = `To lose weight, enter less than ${now} kg.`
  }
  if (!between(d.height_cm, 100, 250)) errors.height_cm = 'Enter your height in cm, such as 165.'
  if (!d.activity) errors.activity = 'Choose one.'
  return { ...errors, ...personErrors(d) }
}

type Person = Pick<Profile, 'birth_date' | 'sex'>
type Body = Person & Pick<Profile, 'goal' | 'current_kg' | 'goal_kg' | 'height_cm' | 'activity'>

export const personAnswers = (d: BodyDraft): Person => ({ birth_date: d.birth_date, sex: d.sex as Profile['sex'] })
/** Only call these when there are no errors. */
export function bodyAnswers(d: BodyDraft): Body {
  const current = readNumber(d.current_kg)!
  return {
    ...personAnswers(d),
    goal: d.goal as Profile['goal'],
    current_kg: current,
    goal_kg: readNumber(d.goal_kg) ?? current,
    height_cm: readNumber(d.height_cm)!,
    activity: d.activity as Profile['activity'],
  }
}

export type ExerciseAnswers = Pick<Profile, 'place' | 'days_per_week' | 'level'>
export type ExerciseDraft = { place: Profile['place'] | ''; days_per_week: number; level: Profile['level'] | '' }
/** 0 days means not answered yet. */
export const NO_EXERCISE: ExerciseDraft = { place: '', days_per_week: 0, level: '' }
export const EXERCISE_FIELDS = Object.keys(NO_EXERCISE)

export function exerciseErrors(d: ExerciseDraft): Errors {
  const errors: Errors = {}
  if (!d.place) errors.place = 'Choose where you exercise.'
  if (!d.days_per_week) errors.days_per_week = 'Choose the number of days.'
  if (!d.level) errors.level = 'Choose one.'
  return errors
}
