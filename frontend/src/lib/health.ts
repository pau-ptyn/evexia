import type { Access, Profile } from '../api/types'

export type HealthAnswers = Pick<Profile, 'pregnant_or_breastfeeding' | 'eating_disorder' | 'kidney_disease' | 'other_condition' | 'doctor_ok'>

export const needsDoctor = (a: HealthAnswers) => (a.kidney_disease || a.other_condition) && !a.doctor_ok

/** The server decides what is shown. These two only decide which questions make sense before saving. */
export const asksForWeight = (a: HealthAnswers) => !a.eating_disorder && !a.pregnant_or_breastfeeding && !needsDoctor(a)
export const asksForExercise = (a: HealthAnswers) => !a.pregnant_or_breastfeeding && !needsDoctor(a)

/**
 * The server needs every field, but we do not ask some people about weight or exercise.
 * These stand in. They are never shown, and `asksForWeight` turning true asks for the real ones first.
 */
export const NOT_ASKED = {
  goal: 'maintain',
  current_kg: 60,
  goal_kg: 60,
  height_cm: 160,
  activity: 'light',
  place: 'home',
  days_per_week: 3,
  level: 'beginner',
} as const satisfies Partial<Profile>

export const NO_ACCESS: Access = { calories: false, food_log: false, weight: false, plan: false, protein: false, activity: false }

export const WARNING = [
  'Evexia gives estimates for healthy adults 18 and older. It is not medical advice. Do not use it to lose weight if you are pregnant, breastfeeding, or have or had an eating disorder.',
  'Talk to a doctor first if you have diabetes, kidney disease or another health condition, take regular medicine, follow a special diet, or lost weight without trying. If you use insulin or diabetes pills, eating less can make your blood sugar too low.',
  'Stop and get medical help if you feel faint, confused or unwell.',
]
