import type { DayState, Pose } from '../art'

export type Range = [low: number, high: number]

export interface User {
  id: string
  email: string
  is_demo: boolean
  has_profile: boolean
  ai_consent: boolean
  /** False when the terms changed after this person agreed. */
  terms_ok: boolean
  /** When this person last deleted all their steps. Empty: never. Send it back as it is, it is compared exactly. */
  steps_deleted_at?: string | null
  /** This person decides about reward requests. */
  is_owner?: boolean
}

export interface UserAndCode {
  user: User
  recovery_code: string
}

export type Goal = 'gain' | 'lose' | 'maintain'

export interface Profile {
  goal: Goal
  current_kg: number
  goal_kg: number
  height_cm: number
  birth_date: string
  sex: 'male' | 'female'
  activity: 'sitting' | 'light' | 'moderate' | 'very_active'
  place: 'home' | 'home_equipment' | 'gym'
  days_per_week: number
  level: 'beginner' | 'intermediate'
  pregnant_or_breastfeeding: boolean
  eating_disorder: boolean
  kidney_disease: boolean
  other_condition: boolean
  doctor_ok: boolean
}

export interface Access {
  calories: boolean
  food_log: boolean
  weight: boolean
  plan: boolean
  protein: boolean
  /** Steps and the exercise check. */
  activity: boolean
}

export interface Target {
  starts_on: string
  mode: Goal
  kcal: number
  kcal_low: number
  kcal_high: number
  maintenance_kcal: number
  protein_g: number | null
  reason: string
}

export interface ProfilePage {
  profile: Profile | null
  access: Access
  target: Target | null
  message: string | null
}

export interface WeighInPage {
  items: { date: string; kg: number }[]
  weekly: { monday: string; average_kg: number; count: number }[]
}

export interface Food {
  id: number
  name: string
  source_label: string
  kcal_100g: number
  portions: { label: string; grams: number }[]
}

export interface Nutrition {
  kcal: Range
  protein: Range
  carbs: Range
  fat: Range
}

export interface MealItem extends Nutrition {
  food: Food
  grams_low: number
  grams_high: number
}

export interface ReadItem {
  read_name: string
  grams_low: number
  grams_likely: number
  grams_high: number
  item: MealItem | null
  check: boolean
  check_reason: string | null
  choices: Food[]
}

export interface ReadResult {
  items: ReadItem[]
  total: Nutrition
  scans_left: number
}

export type Method = 'photo' | 'text' | 'search'

export interface NewMeal {
  client_id: string
  date: string
  method: Method
  items: { food_id: number; grams_low: number; grams_high: number; confirmed: boolean }[]
}

export interface SavedItem extends Nutrition {
  food_id: number | null
  name: string
  source_label: string
  grams_low: number
  grams_high: number
}

export interface SavedMeal {
  id: string
  client_id: string
  date: string
  method: Method
  items: SavedItem[]
  total: Nutrition
}

export interface PlanItem {
  /** Id of the exercise. */
  exercise?: string
  name: string
  sets: number | null
  reps: number | null
  seconds: number | null
  minutes: number | null
  pose: Pose
  steps: string[]
}

export interface Day {
  date: string
  /** null: no plan for this day. */
  state: DayState | null
  title: string
  minutes: number
  pose: Pose | null
  items: PlanItem[]
}

/** Every part is left out when there is no data or the person may not see it. */
export interface ReportBody {
  average_kg?: number
  change_kg?: number
  average_kcal_low?: number
  average_kcal_high?: number
  days_logged?: number
  average_protein?: number
  workouts_done?: number
  workouts_planned?: number
  target_changed?: boolean
  reason?: string
}

export interface ProgressPage {
  week: { done: number; planned: number; cardio_minutes: number; strength_days: number }
  reports: { monday: string; body: ReportBody }[]
}

export interface TelegramStatus {
  linked: boolean
  available: boolean
}
