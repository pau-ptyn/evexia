import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { ApiError, api } from '../api/client'
import { useMe, useProfile } from '../api/queries'
import type { User } from '../api/types'
import { useActivityWeek, type ActivityDay } from './checks'
import { addDays, mondayOf, today } from './dates'

/** What the Android app's `Steps` plugin answers. The contract is docs/activity-design.md. */
export interface StepStatus { supported: boolean; allowed: boolean; on: boolean }
export interface StepDay { date: string; steps: number }

interface StepsPlugin {
  status(): Promise<StepStatus>
  /** Counting goes on from the higher number: the phone's own, or this one from the account. */
  start(account: StepDay): Promise<StepStatus>
  stop(): Promise<unknown>
  days(): Promise<{ days: StepDay[] }>
  /** Stops too. With goOn it only deletes the numbers, and counting goes on from zero if it is on. */
  clear(how?: { goOn: boolean }): Promise<unknown>
  addListener(event: 'steps', listener: (day: StepDay) => void): { remove(): Promise<void> }
  /** Counting was turned off with the notification. */
  addListener(event: 'status', listener: () => void): { remove(): Promise<void> }
}

const inApp = () => window.Capacitor?.isNativePlatform() === true
const plugin = () => (inApp() ? (window.Capacitor!.Plugins as { Steps?: StepsPlugin }).Steps : undefined)

/** 'old_app' is an Android app from before steps were added. */
export const stepsPlace = () => (plugin() ? 'phone' : inApp() ? 'old_app' : 'website')

/** Who turned counting on. The numbers on the phone belong to this person only, even when their login ends by itself. */
const OWNER = 'evexia-steps-owner'
const owner = () => localStorage.getItem(OWNER)
/** The account's `steps_deleted_at` when these numbers began. The server takes them only while it is still the same. */
const DELETED = 'evexia-steps-deleted'

const EVERY = 3 * 60_000
const OLDEST = 7
const MOST = 100_000
const SAVE = ['steps', 'save']
/** The last send. Deleting waits for it, so that a late one cannot bring steps back. */
let sending: Promise<unknown> = Promise.resolve()

let clearing: Promise<unknown> = Promise.resolve()

/**
 * The steps were deleted on the website or on another phone, so the numbers here must go too. Counting goes on from
 * zero. One at a time, so a second call cannot delete the new steps. Says if it deleted something.
 */
function clearDeleted(userId: string, deletedAt: string | null): Promise<boolean> {
  const work = clearing.then(async () => {
    const phone = plugin()
    if (!phone || owner() !== userId || (localStorage.getItem(DELETED) ?? '') === (deletedAt ?? '')) return false
    await phone.clear({ goOn: true })
    localStorage.setItem(DELETED, deletedAt ?? '')
    return true
  })
  clearing = work.catch(() => {})
  return work
}

/** Sends the phone's numbers to the account. Sends nothing when they belong to somebody else. */
export async function saveSteps(userId: string, deletedAt: string | null): Promise<StepDay[]> {
  const phone = plugin()
  if (!phone || owner() !== userId) return []
  await clearDeleted(userId, deletedAt)
  const now = today()
  const days = (await phone.days()).days
    .filter((d) => d.date <= now && d.date >= addDays(now, -OLDEST) && d.steps >= 0 && d.steps <= MOST)
    .map(({ date, steps }) => ({ date, steps }))
  if (!days.length || owner() !== userId) return []
  const sent = api<{ days: StepDay[] }>('/activity/steps', { method: 'PUT', body: { days, deleted_at: deletedAt } })
  sending = sent.catch(() => {})
  return (await sent).days
}

/** For log out and account deletion: stops counting and deletes every number on the phone. Never throws, so it cannot block leaving. */
export async function stopAndClear(): Promise<boolean> {
  try {
    await plugin()?.clear()
    localStorage.removeItem(OWNER)
    localStorage.removeItem(DELETED)
    return true
  } catch {
    return false // The owner stays written down, so the next person never sees these numbers.
  }
}

/** Refused: the person was asked, and Android still does not allow it. */
export const useStepStatus = () =>
  useQuery({
    queryKey: ['steps', 'status'],
    enabled: stepsPlace() === 'phone',
    queryFn: async () => {
      const status = await plugin()!.status()
      return { ...status, refused: !status.allowed && (status.on || owner() !== null) }
    },
  })

const usePhoneDays = () =>
  useQuery({ queryKey: ['steps', 'days'], enabled: stepsPlace() === 'phone', queryFn: async () => (await plugin()!.days()).days })

/** Today's steps from the phone and from the account. The higher one counts, as on the server. null: nothing was counted. */
export function useStepsToday(user: User, enabled: boolean) {
  const date = today()
  const phone = usePhoneDays()
  const week = useActivityWeek(mondayOf(date), enabled)
  const saving = useMutationState({ filters: { mutationKey: SAVE }, select: (m) => m.state.error })
  const mine = owner() === user.id && !user.is_demo
  const counted = mine ? phone.data?.find((d) => d.date === date)?.steps : undefined
  const saved = week.data?.find((d) => d.date === date)?.steps ?? undefined
  return {
    steps: counted === undefined && saved === undefined ? null : Math.max(counted ?? 0, saved ?? 0),
    /** The phone has steps that the account does not have yet. */
    unsaved: counted !== undefined && counted > (saved ?? -1) && (!user.terms_ok || Boolean(saving.at(-1))),
    phone,
    week,
  }
}

export function useTurnSteps(userId: string) {
  const client = useQueryClient()
  const onSettled = () => client.invalidateQueries({ queryKey: ['steps'] })
  const on = useMutation({
    mutationFn: async () => {
      const phone = plugin()!
      // First the deletion time, then the number. A deletion between them then makes the server refuse the number.
      const { user } = await api<{ user: User }>('/auth/me')
      client.setQueryData(['me'], user)
      const deletedAt = user.steps_deleted_at ?? null
      const date = today()
      const week = await api<{ days: ActivityDay[] }>(`/activity/week/${mondayOf(date)}`)
      const before = owner()
      if (before === userId) await clearDeleted(userId, deletedAt)
      else {
        if (before) await phone.clear()
        localStorage.setItem(DELETED, deletedAt ?? '')
        localStorage.setItem(OWNER, userId)
      }
      return phone.start({ date, steps: week.days.find((d) => d.date === date)?.steps ?? 0 })
    },
    onSettled,
  })
  const off = useMutation({ mutationFn: async () => void (await plugin()!.stop()), onSettled })
  return { on, off }
}

/** Stops counting, then deletes every step on this phone and in the account. */
export function useDeleteSteps() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      if (!(await stopAndClear())) throw new Error('The phone did not delete its steps.')
      await sending
      await api('/activity/steps', { method: 'DELETE' })
    },
    onSettled: () => Promise.all(['steps', 'activity', 'rewards', 'me'].map((key) => client.invalidateQueries({ queryKey: [key] }))),
  })
}

/**
 * Keeps the account up to date while a person is signed in: when the app opens, when it comes back to the front,
 * and at most every 3 minutes while steps arrive. Use it once, above every signed-in page. Does nothing on the website.
 */
export function useStepSync() {
  const client = useQueryClient()
  const here = stepsPlace() === 'phone'
  const user = useMe().data
  const id = user?.id
  const real = here && Boolean(user?.has_profile) && !user?.is_demo
  const access = useProfile(real).data?.access
  const allowed = real ? access?.activity : undefined
  const agreed = user?.terms_ok === true
  const sample = user?.is_demo === true
  const signedOut = user === null // never after a network error
  const deletedAt = user?.steps_deleted_at ?? null
  const { mutate: save } = useMutation({
    mutationKey: SAVE,
    mutationFn: ({ id, deletedAt }: { id: string; deletedAt: string | null }) => saveSteps(id, deletedAt),
    onSuccess: (days) => {
      const by = new Map(days.map((d) => [d.date, d.steps]))
      client.setQueriesData<ActivityDay[]>({ queryKey: ['activity'] }, (days) => days?.map((d) => ({ ...d, steps: by.get(d.date) ?? d.steps })))
      if (days.length) void client.invalidateQueries({ queryKey: ['rewards'] })
    },
    onError: (e) => {
      // Deleted somewhere else a moment ago. The new answer about the person brings the time of it.
      if (e instanceof ApiError && e.code === 'steps_deleted') void client.invalidateQueries({ queryKey: ['me'] })
    },
  })

  useEffect(() => {
    // The login ended, or the account was deleted on the website. The numbers stay here, for their owner only.
    if (here && signedOut && owner()) plugin()?.stop().catch(() => {})
  }, [here, signedOut])

  useEffect(() => {
    // Somebody else's login ended without a log out. Their numbers must not reach this account.
    // The sample account can save nothing, so a look at it deletes nothing.
    if (here && id && !sample && owner() && owner() !== id) void stopAndClear().then(() => client.invalidateQueries({ queryKey: ['steps'] }))
  }, [here, id, sample, client])

  useEffect(() => {
    // Not only before a save: old numbers must not stay on the screen when nothing can be saved.
    if (!here || !id) return
    clearDeleted(id, deletedAt).then(
      (cleared) => cleared && ['steps', 'activity', 'rewards'].forEach((key) => void client.invalidateQueries({ queryKey: [key] })),
      () => {}, // the next save tries again
    )
  }, [here, id, deletedAt, client])

  useEffect(() => {
    if (!here || !id) return
    const listener = plugin()?.addListener('status', () => void client.invalidateQueries({ queryKey: ['steps'] }))
    return () => void listener?.remove()
  }, [here, id, client])

  useEffect(() => {
    // New health answers can hide steps. Counting must not go on where the person cannot turn it off.
    if (allowed === false) plugin()?.stop().then(() => client.invalidateQueries({ queryKey: ['steps'] }), () => {})
  }, [allowed, client])

  useEffect(() => {
    if (!id || !allowed) return
    let last = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const send = () => {
      clearTimeout(timer)
      timer = undefined
      last = Date.now()
      if (agreed) save({ id, deletedAt })
    }
    const back = () => {
      if (document.visibilityState !== 'visible') return
      void client.invalidateQueries({ queryKey: ['steps'] }) // Android's settings may have changed too.
      send()
    }
    const listener = plugin()?.addListener('steps', ({ date, steps }) => {
      client.setQueryData<StepDay[]>(['steps', 'days'], (days = []) => [...days.filter((d) => d.date !== date), { date, steps }])
      timer ??= setTimeout(send, Math.max(0, last + EVERY - Date.now()))
    })
    send()
    document.addEventListener('visibilitychange', back)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', back)
      void listener?.remove()
    }
  }, [id, allowed, agreed, deletedAt, client, save])
}

/** The short text under "Steps" in the settings list. */
export function useStepsLine() {
  const { data } = useStepStatus()
  if (stepsPlace() !== 'phone') return stepsPlace() === 'website' ? 'Needs the Android app' : 'Needs the newest app'
  if (!data) return 'Count my steps'
  if (!data.supported) return 'No step sensor'
  return data.refused ? 'Not allowed by Android' : data.on ? 'On' : 'Off'
}
