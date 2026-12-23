import { MutationCache, QueryCache, QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { clearDraft } from '../lib/draft'
import { clearStart } from '../lib/start'
import { monthOf } from '../lib/dates'
import { api, isNoAnswer, isSignedOut, post } from './client'
import type { Day, Food, MealItem, Nutrition, Profile, ProfilePage, ProgressPage, SavedMeal, TelegramStatus, User, WeighInPage } from './types'

export type Left = 'logged_out' | 'deleted'

/** Forget everything about the person who was signed in. `left` tells the page guard where to go next. */
export function forget(client: QueryClient, left?: Left) {
  clearDraft()
  client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
  if (left) {
    clearStart()
    client.setQueryData(['left'], left)
  }
  client.setQueryData(['me'], null)
}

/** Another person signed in, or the same person again. `isNew` keeps the answers that belong to a new account. */
export function signedIn(client: QueryClient, user: User, isNew = false) {
  clearDraft()
  if (!isNew) clearStart()
  client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
  client.setQueryData(['me'], user)
}

export function newQueryClient() {
  const watch = (e: unknown) => {
    if (isSignedOut(e)) forget(client)
  }
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: watch }),
    mutationCache: new MutationCache({ onError: watch }),
    defaultOptions: {
      queries: {
        // "always": without internet the request fails and we can say so, instead of waiting without a word.
        networkMode: 'always',
        staleTime: 15_000,
        retry: (count, e) => isNoAnswer(e) && navigator.onLine && count < 5,
        retryDelay: (count) => Math.min(1000 * 2 ** count, 8000),
      },
      mutations: { networkMode: 'always', retry: false },
    },
  })
  return client
}

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    staleTime: Infinity,
    queryFn: async () => {
      try {
        return (await api<{ user: User }>('/auth/me')).user
      } catch (e) {
        if (isSignedOut(e)) return null
        throw e
      }
    },
  })
}

export const useProfile = (enabled = true) => useQuery({ queryKey: ['profile'], enabled, queryFn: () => api<ProfilePage>('/profile') })

export function useSaveProfile() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (profile: Profile) => api<ProfilePage>('/profile', { method: 'PUT', body: profile }),
    onSuccess: async (page) => {
      client.setQueryData(['profile'], page)
      client.setQueryData<User | null>(['me'], (me) => me && { ...me, has_profile: true })
      // New answers can hide or change every other page.
      client.resetQueries({ predicate: (q) => !['me', 'profile', 'telegram'].includes(String(q.queryKey[0])) })
    },
  })
}

export const useMeals = (date: string, enabled = true) =>
  useQuery({ queryKey: ['meals', date], enabled, queryFn: () => api<{ meals: SavedMeal[]; total: Nutrition }>(`/meals?date=${date}`) })

export function useDeleteMeal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/meals/${id}`, { method: 'DELETE' }),
    onSettled: () => client.invalidateQueries({ queryKey: ['meals'] }),
  })
}

export const useFoods = (text: string) =>
  useQuery({
    queryKey: ['foods', text],
    enabled: text.length >= 2,
    staleTime: 10 * 60_000,
    queryFn: ({ signal }) => api<{ items: Food[] }>(`/foods?q=${encodeURIComponent(text)}`, { signal }).then((r) => r.items),
  })

/** One food and amount. Each amount has its own answer, so a late reply can never show on a newer number. */
export const previewQuery = (foodId: number, low: number, high: number, known?: MealItem) => ({
  queryKey: ['preview', foodId, low, high],
  staleTime: Infinity,
  initialData: known,
  queryFn: async ({ signal }: { signal: AbortSignal }) => {
    const body = { items: [{ food_id: foodId, grams_low: low, grams_high: high }] }
    return (await api<{ items: MealItem[] }>('/meals/preview', { method: 'POST', body, signal })).items[0]
  },
})

export const useMonth = (month: string, enabled = true) =>
  useQuery({ queryKey: ['calendar', month], enabled, queryFn: () => api<{ days: Day[] }>(`/calendar?month=${month}`).then((r) => r.days) })

/** Days of up to two months, by date. A week or "tomorrow" can start in one month and end in the next. */
export function useDays(dates: string[], enabled = true) {
  const first = useMonth(monthOf(dates[0]), enabled)
  const last = useMonth(monthOf(dates[dates.length - 1]), enabled)
  const all = new Map([...(first.data ?? []), ...(last.data ?? [])].map((d) => [d.date, d]))
  return {
    days: dates.map((d) => all.get(d)).filter((d) => d !== undefined),
    isPending: first.isPending || last.isPending,
    isFetching: first.isFetching || last.isFetching,
    error: first.error ?? last.error,
    refetch: () => Promise.all([first.refetch(), last.refetch()]),
  }
}

function useDayChange<T>(change: (body: T) => Promise<Day[]>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: change,
    onSuccess: (changed) => {
      const by = new Map(changed.map((d) => [d.date, d]))
      client.setQueriesData<Day[]>({ queryKey: ['calendar'] }, (days) => days?.map((d) => by.get(d.date) ?? d))
      client.invalidateQueries({ queryKey: ['progress'] })
    },
    onError: () => client.invalidateQueries({ queryKey: ['calendar'] }),
  })
}

export const useMarkDone = (date: string) => useDayChange(async (done: boolean) => [(await post<{ day: Day }>(`/plan/${date}/done`, { done })).day])
export const useMoveDay = (date: string) => useDayChange(async (to: string) => (await post<{ days: Day[] }>(`/plan/${date}/move`, { to })).days)

export const useProgress = () => useQuery({ queryKey: ['progress'], queryFn: () => api<ProgressPage>('/progress') })

export const useWeighIns = (enabled: boolean) => useQuery({ queryKey: ['weigh-ins'], enabled, queryFn: () => api<WeighInPage>('/weigh-ins') })

export function useAddWeighIn() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { date: string; kg: number; confirmed?: boolean }) => post<WeighInPage>('/weigh-ins', body),
    onSuccess: (page) => {
      client.setQueryData(['weigh-ins'], page)
      client.invalidateQueries({ queryKey: ['profile'] }) // the target and the plan can stop or come back with the weight
      client.invalidateQueries({ queryKey: ['calendar'] })
    },
  })
}

export const useTelegram = () => useQuery({ queryKey: ['telegram'], queryFn: () => api<TelegramStatus>('/telegram') })
