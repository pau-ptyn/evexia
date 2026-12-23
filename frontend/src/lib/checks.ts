import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, api, post } from '../api/client'
import type { Exercise, HoldExercise, RepExercise } from '../pose/types'

export interface NewCheck {
  client_id: string
  exercise: Exercise
  /** null for a plank, where only the time counts. */
  reps: number | null
  seconds: number
}

export interface Check {
  id: string
  exercise: Exercise
  reps: number | null
  seconds: number
  at: string
}

export interface ActivityDay {
  date: string
  /** null: nothing was measured that day. */
  steps: number | null
  checks: Check[]
}

/** The most that the server takes in one check. */
export const MAX_REPS = 500
export const MAX_SECONDS = 3600

const HOLDS: Record<HoldExercise, string> = { plank: 'Plank', side_plank: 'Side plank' }
export const isHold = (exercise: Exercise): exercise is HoldExercise => exercise in HOLDS

const NAMES: Record<RepExercise, [one: string, more: string]> = { squat: ['squat', 'squats'], push_up: ['push-up', 'push-ups'] }

/** "1 squat" or "12 push-ups" */
export const repsText = (exercise: RepExercise, reps: number) => `${reps} ${NAMES[exercise][reps === 1 ? 0 : 1]}`

/** "45 seconds" or "1 min 5 s" */
export const timeText = (seconds: number) =>
  seconds < 60 ? `${seconds} ${seconds === 1 ? 'second' : 'seconds'}` : `${Math.floor(seconds / 60)} min${seconds % 60 ? ` ${seconds % 60} s` : ''}`

/** "12 push-ups" or "Plank for 45 seconds" */
export const checkText = ({ exercise, reps, seconds }: Pick<Check, 'exercise' | 'reps' | 'seconds'>) =>
  isHold(exercise) ? `${HOLDS[exercise]} for ${timeText(seconds)}` : repsText(exercise, reps ?? 0)

/** Steps and checks of the seven days from `monday`. */
export const useActivityWeek = (monday: string, enabled = true) =>
  useQuery({ queryKey: ['activity', monday], enabled, queryFn: () => api<{ days: ActivityDay[] }>(`/activity/week/${monday}`).then((r) => r.days) })

/** Send the same `client_id` again after a failure: the server then keeps only one. */
export function useSaveCheck() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (check: NewCheck) => post<Check>('/activity/checks', check),
    onSuccess: () => ['activity', 'rewards'].forEach((key) => void client.invalidateQueries({ queryKey: [key] })),
    onError: (e) => {
      // The terms changed during this visit: the new answer about the person brings the question.
      if (e instanceof ApiError && e.code === 'terms_needed') void client.invalidateQueries({ queryKey: ['me'] })
    },
  })
}

export function useDeleteCheck() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/activity/checks/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) =>
      client.setQueriesData<ActivityDay[]>({ queryKey: ['activity'] }, (days) => days?.map((d) => ({ ...d, checks: d.checks.filter((c) => c.id !== id) }))),
    onSettled: () => ['activity', 'rewards'].forEach((key) => void client.invalidateQueries({ queryKey: [key] })),
  })
}
