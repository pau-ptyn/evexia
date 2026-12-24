/** The answers of a new person, from the first choice until they are saved in the account. */
import { useSyncExternalStore } from 'react'
import type { Profile } from '../api/types'
import { bodyAnswers, bodyErrors, exerciseErrors, healthAnswers, healthErrors, NO_ANSWERS, NO_BODY, NO_EXERCISE, personAnswers, personErrors, type BodyDraft, type ExerciseAnswers, type ExerciseDraft, type HealthDraft } from './answers'
import type { Errors } from './formErrors'
import { asksForExercise, asksForWeight, NOT_ASKED } from './health'
import { TERMS } from './terms'

export interface StartDraft {
  /** The goal is in here too, although it is asked first. */
  body: BodyDraft
  health: HealthDraft
  exercise: ExerciseDraft
  adult: boolean
  /** The version of the terms the person agreed to. */
  agreed: string | null
  /** The person is done, so the answers can be saved as soon as there is an account. */
  finished: boolean
}

const KEY = 'evexia-start'
const EMPTY: StartDraft = { body: NO_BODY, health: NO_ANSWERS, exercise: NO_EXERCISE, adult: false, agreed: null, finished: false }

/** This tab's storage, so looking up the invite code in another app does not lose anything. Never the password or email. */
export function loadStart(): StartDraft {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    if (!saved) return EMPTY
    return { ...EMPTY, ...saved, body: { ...NO_BODY, ...saved.body }, health: { ...NO_ANSWERS, ...saved.health }, exercise: { ...NO_EXERCISE, ...saved.exercise } }
  } catch {
    return EMPTY
  }
}

let start = loadStart()
const watchers = new Set<() => void>()

function set(next: StartDraft) {
  start = next
  try {
    if (next === EMPTY) sessionStorage.removeItem(KEY)
    else sessionStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Storage can be blocked. The answers still work until the page closes.
  }
  watchers.forEach((tell) => tell())
}

const watch = (tell: () => void) => {
  watchers.add(tell)
  return () => watchers.delete(tell)
}
export const useStart = () => useSyncExternalStore(watch, () => start)
export const editStart = (part: Partial<StartDraft>) => set({ ...start, ...part })
export const clearStart = () => set(EMPTY)
export const hasStarted = (s: StartDraft) => s !== EMPTY

export type Step = 'goal' | 'health' | 'body' | 'exercise'
const healthDone = (s: StartDraft) => !Object.keys(healthErrors(s.health, s.body.sex)).length
/** False once the health answers rule out a target. */
export const wantsWeight = (s: StartDraft) => !healthDone(s) || asksForWeight(healthAnswers(s.health))
const wantsExercise = (s: StartDraft) => !healthDone(s) || asksForExercise(healthAnswers(s.health))

export const stepsFor = (s: StartDraft): Step[] => (wantsExercise(s) ? ['goal', 'health', 'body', 'exercise'] : ['goal', 'health', 'body'])

export function stepErrors(s: StartDraft, step: Step): Errors {
  if (step === 'goal') return s.body.goal ? {} : { goal: 'Choose a goal.' }
  if (step === 'health') return healthErrors(s.health, s.body.sex)
  if (step === 'exercise') return exerciseErrors(s.exercise)
  return wantsWeight(s) ? bodyErrors(s.body) : personErrors(s.body)
}

/** The number of the first step that is not complete, or null when all are. */
export function firstMissing(s: StartDraft): number | null {
  const n = stepsFor(s).findIndex((step) => !(step === 'goal' && !wantsWeight(s)) && Object.keys(stepErrors(s, step)).length)
  return n < 0 ? null : n + 1
}

/** Someone who must not see a target should not meet the goal or a weight they typed again. */
export function forgetWeight() {
  if (!wantsWeight(start)) editStart({ body: { ...NO_BODY, birth_date: start.body.birth_date, sex: start.body.sex } })
}

export const agreedToTerms = (s: StartDraft) => s.adult && s.agreed === TERMS

/** Where a guest has to go before making an account, or null when everything is there. */
export function pageBeforeAccount(s: StartDraft): string | null {
  const step = firstMissing(s)
  return step ? `/start?step=${step}` : agreedToTerms(s) ? null : '/start/terms'
}

/** Only call this when nothing is missing. */
export function profileFrom(s: StartDraft): Profile {
  const health = healthAnswers(s.health)
  return {
    ...NOT_ASKED,
    ...health,
    ...(asksForWeight(health) ? bodyAnswers(s.body) : personAnswers(s.body)),
    ...(asksForExercise(health) ? (s.exercise as ExerciseAnswers) : {}),
  }
}
