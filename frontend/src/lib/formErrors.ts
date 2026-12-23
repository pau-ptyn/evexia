import { ApiError } from '../api/client'

export type Errors = Record<string, string>

/** Server codes that belong next to one field instead of under the form. */
const FIELD_OF: Record<string, string> = {
  bad_invite: 'invite_code',
  email_taken: 'email',
  wrong_password: 'password',
  under_18: 'birth_date',
  goal_direction: 'goal_kg',
  goal_too_high: 'goal_kg',
  underweight: 'goal_kg',
  future_date: 'date',
}

const FIELD_HELP: Record<string, string> = {
  email: 'Check this email address.',
  new_password: 'Use 10 to 200 characters.',
  password: 'Use 10 to 200 characters.',
  birth_date: 'Check this date.',
  height_cm: 'Enter a height from 100 to 250 cm.',
  current_kg: 'Enter a weight from 21 to 399 kg.',
  goal_kg: 'Enter a weight from 21 to 399 kg.',
  kg: 'Enter a weight from 21 to 399 kg.',
}

/** Splits a server error into messages for fields on this form, and the rest. */
export function serverErrors(error: unknown, fields: readonly string[]): { errors: Errors; rest: unknown } {
  if (!(error instanceof ApiError)) return { errors: {}, rest: error }
  const one = FIELD_OF[error.code]
  if (one && fields.includes(one)) return { errors: { [one]: error.message }, rest: null }
  const known = error.fields.filter((f) => fields.includes(f))
  if (known.length) return { errors: Object.fromEntries(known.map((f) => [f, FIELD_HELP[f] ?? 'Check this answer.'])), rest: null }
  return { errors: {}, rest: error }
}

export const passwordProblem = (password: string): string | null => (password.length < 10 ? 'Use 10 characters or more.' : null)
