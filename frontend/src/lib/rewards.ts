import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { ApiError, api, blob, post } from '../api/client'

export interface Points {
  earned: number
  spent: number
  /** Points that can be used now. */
  available: number
  /** After the limits, so the total can be lower than steps and exercise together. */
  today: { steps: number; exercise: number; total: number }
  week: { total: number }
}

export interface Rules {
  steps_per_point: number
  reps_per_point: number
  seconds_per_point: number
  steps_max: number
  exercise_max: number
  day_max: number
  week_max: number
}

export interface Badge {
  id: string
  name: string
  text: string
  have: number
  need: number
  /** null: not reached yet. */
  earned_on: string | null
}

export interface Reward {
  pesos: number
  points: number
  enough: boolean
}

export type RequestStatus = 'asked' | 'paid' | 'refused' | 'cancelled'

export interface RewardRequest {
  id: string
  pesos: number
  points: number
  status: RequestStatus
  asked_at: string
  decided_at: string | null
  /** The owner's reason. */
  note: string | null
}

export interface RewardsPage {
  points: Points
  rules: Rules
  badges: Badge[]
  rewards: Reward[]
  can_request: boolean
  /** One sentence for the person. Too few points is not here: that is `enough`. */
  why_not: string | null
  requests: RewardRequest[]
}

export interface ProofDay {
  date: string
  steps: number
  squats: number
  push_ups: number
  plank_seconds: number
  points: number
}

/** What the owner sees. */
export interface OwnerRequest extends RewardRequest {
  email: string
  proof: { earned: number; spent_before: number; days: ProofDay[] }
  emailed_at: string | null
  has_qr: boolean
}

/** "₱100" */
export const pesosText = (pesos: number) => `\u20B1${pesos.toLocaleString('en-US')}`

/** "1 point" or "1,200 points" */
export const pointsText = (points: number) => `${points.toLocaleString('en-US')} ${points === 1 ? 'point' : 'points'}`

const STATUS: Record<RequestStatus, string> = { asked: 'Waiting', paid: 'Paid', refused: 'Refused', cancelled: 'Removed' }
export const statusText = ({ status }: Pick<RewardRequest, 'status'>) => STATUS[status]

export const useRewards = (enabled = true) => useQuery({ queryKey: ['rewards'], enabled, queryFn: () => api<RewardsPage>('/rewards') })

/** Send the same `client_id` again after a failure: the server then keeps only one. */
export function useAskReward() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ pesos, photo, client_id }: { pesos: number; photo: Blob; client_id: string }) => {
      const form = new FormData()
      form.append('photo', photo, 'qr.jpg')
      form.append('pesos', String(pesos))
      form.append('client_id', client_id)
      return (await post<{ request: RewardRequest }>('/rewards/requests', form)).request
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['rewards'] }),
    onError: (e) => {
      if (!(e instanceof ApiError)) return
      // The terms changed during this visit: the new answer about the person brings the question.
      if (e.code === 'terms_needed') void client.invalidateQueries({ queryKey: ['me'] })
      // The points, the month or an open request are not as this page shows them.
      if (e.status === 409) void client.invalidateQueries({ queryKey: ['rewards'] })
    },
  })
}

export function useCancelReward() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/rewards/requests/${id}`, { method: 'DELETE' }),
    onSettled: () => void client.invalidateQueries({ queryKey: ['rewards'] }),
  })
}

export const useOwnerRequests = (enabled = true) =>
  useQuery({ queryKey: ['rewards', 'owner'], enabled, queryFn: () => api<{ requests: OwnerRequest[] }>('/rewards/owner').then((r) => r.requests) })

/** The QR code of one request, for an <img>. null: closed. The picture is forgotten when it closes. */
export function useQrPicture(id: string | null) {
  // Not under ['rewards']: a decision deletes the picture, so it must not be asked for again.
  const { data, error } = useQuery({
    queryKey: ['reward-qr', id],
    enabled: id !== null,
    staleTime: Infinity,
    gcTime: 0,
    queryFn: ({ signal }) => blob(`/rewards/owner/${id}/qr`, { signal }),
  })
  const [shown, setShown] = useState<{ data: Blob; url: string } | null>(null)
  useEffect(() => {
    if (!data) return
    const url = URL.createObjectURL(data)
    // oxlint-disable-next-line react/set-state-in-effect -- the address must be made and taken back together
    setShown({ data, url })
    return () => {
      URL.revokeObjectURL(url)
      setShown(null)
    }
  }, [data])
  // Never the picture of another request, not even for a moment: the owner pays to it.
  const url = data && shown?.data === data ? shown.url : null
  return { url, error, isPending: id !== null && !url && !error }
}

export function useDecideReward() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, decision, note }: { id: string; decision: 'paid' | 'refused'; note: string | null }) =>
      (await post<{ request: OwnerRequest }>(`/rewards/owner/${id}`, { decision, note })).request,
    onSettled: () => void client.invalidateQueries({ queryKey: ['rewards'] }),
  })
}
