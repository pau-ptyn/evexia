import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { newQueryClient } from '../api/queries'
import { ALL, Failure, page, serve, USER } from '../test/server'
import { addDays, today, weekOf } from './dates'
import { saveSteps, stepsPlace, stopAndClear, useStepSync, useTurnSteps, type StepDay } from './steps'

const OWNER = 'evexia-steps-owner'
const DELETED = 'evexia-steps-deleted'
const T1 = '2026-12-23T04:00:00.000001Z'
const T2 = '2026-12-23T05:00:00Z'
const PUT = 'PUT /activity/steps'
const ME = { ...USER, terms_ok: true }
const now = today()

function phone(days: StepDay[] = [{ date: now, steps: 1200 }]) {
  const heard: { event: string; listener: (day: StepDay) => void }[] = []
  const tell = (event: string, day = {} as StepDay) => act(() => heard.filter((h) => h.event === event).forEach((h) => h.listener(day)))
  const Steps = {
    status: vi.fn(async () => ({ supported: true, allowed: true, on: true })),
    start: vi.fn<(day: StepDay) => Promise<unknown>>(async () => ({ supported: true, allowed: true, on: true })),
    stop: vi.fn(async () => {}),
    days: vi.fn(async () => ({ days })),
    clear: vi.fn<(how?: { goOn: boolean }) => Promise<void>>(async () => void (days = [])),
    addListener: vi.fn((event: string, listener: (day: StepDay) => void) => {
      const one = { event, listener }
      heard.push(one)
      return { remove: async () => void heard.splice(heard.indexOf(one), 1) }
    }),
  }
  vi.stubGlobal('Capacitor', { isNativePlatform: () => true, Plugins: { Steps } })
  return { ...Steps, heard, walk: (steps: number) => tell('steps', { date: now, steps }), pressStop: () => tell('status') }
}

function sync(activity = true, more = {}) {
  const api = serve({ 'GET /auth/me': { user: ME }, 'GET /profile': page({ access: { ...ALL, activity } }), [PUT]: (body: unknown) => body, ...more })
  const client = newQueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return { api, client, ...renderHook(() => useStepSync(), { wrapper }) }
}
const front = () => act(() => void document.dispatchEvent(new Event('visibilitychange')))

afterEach(() => localStorage.clear())

test('knows where it runs', () => {
  expect(stepsPlace()).toBe('website')
  vi.stubGlobal('Capacitor', { isNativePlatform: () => true, Plugins: {} })
  expect(stepsPlace()).toBe('old_app')
  phone()
  expect(stepsPlace()).toBe('phone')
})

describe('saveSteps', () => {
  test('sends only days that the server takes', async () => {
    localStorage.setItem(OWNER, 'u1')
    phone([{ date: addDays(now, 1), steps: 1 }, { date: now, steps: 5 }, { date: addDays(now, -7), steps: 7 }, { date: addDays(now, -8), steps: 8 }, { date: addDays(now, -1), steps: 100_001 }])
    const api = serve({ [PUT]: (body: unknown) => body })
    await saveSteps('u1', null)
    expect(api.sent(PUT)).toEqual([{ deleted_at: null, days: [{ date: now, steps: 5 }, { date: addDays(now, -7), steps: 7 }] }])
  })

  test('sends nothing for another person, or when nothing was counted', async () => {
    const api = serve()
    localStorage.setItem(OWNER, 'other')
    phone()
    expect(await saveSteps('u1', null)).toEqual([])
    localStorage.setItem(OWNER, 'u1')
    phone([])
    expect(await saveSteps('u1', null)).toEqual([])
    expect(api.calls).toEqual([])
  })

  test('deletes the numbers from before a new deletion, and never sends them', async () => {
    localStorage.setItem(OWNER, 'u1')
    const app = phone()
    const api = serve({ [PUT]: (body: unknown) => body })
    app.clear.mockRejectedValueOnce(new Error('no'))
    await expect(saveSteps('u1', T1)).rejects.toThrow('no')
    expect(localStorage.getItem(DELETED)).toBeNull()
    await Promise.all([saveSteps('u1', T1), saveSteps('u1', T1)])
    expect(app.clear.mock.calls).toEqual([[{ goOn: true }], [{ goOn: true }]]) // the failure, then once
    expect(api.calls).toEqual([])
    app.days.mockResolvedValue({ days: [{ date: now, steps: 3 }] })
    await saveSteps('u1', T1)
    expect(app.clear).toHaveBeenCalledTimes(2)
    expect(api.sent(PUT)).toEqual([{ deleted_at: T1, days: [{ date: now, steps: 3 }] }])
  })
})

describe('stopAndClear', () => {
  test('is fine on the website', async () => expect(await stopAndClear()).toBe(true))
  test('keeps the owner when the phone could not delete the numbers', async () => {
    localStorage.setItem(OWNER, 'u1')
    localStorage.setItem(DELETED, T1)
    const app = phone()
    app.clear.mockRejectedValueOnce(new Error('no'))
    expect(await stopAndClear()).toBe(false)
    expect(localStorage.getItem(OWNER)).toBe('u1')
    expect(await stopAndClear()).toBe(true)
    expect(localStorage.getItem(OWNER)).toBeNull()
    expect(localStorage.getItem(DELETED)).toBeNull()
  })
})

describe('turning on', () => {
  const WEEK = 'GET /activity/week/' + weekOf(now)[0]
  const week = (steps: number | null) => ({ days: weekOf(now).map((date) => ({ date, steps: date === now ? steps : 9, checks: [] })) })
  function turnOn(answers = {}) {
    const api = serve({ [WEEK]: week(5000), ...answers })
    const client = newQueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
    const { result } = renderHook(() => useTurnSteps(ME.id), { wrapper })
    act(() => result.current.on.mutate())
    return { api, result }
  }

  test('gives the phone the number of the account, asked after the deletion time', async () => {
    const app = phone([])
    const { api } = turnOn({ 'GET /auth/me': { user: { ...ME, steps_deleted_at: T1 } } })
    await waitFor(() => expect(app.start).toHaveBeenCalledWith({ date: now, steps: 5000 }))
    // The other way round, a deletion between the two would let the old number through.
    expect(api.calls.map((c) => c.path)).toEqual(['/auth/me', '/activity/week/' + weekOf(now)[0]])
    expect(localStorage.getItem(DELETED)).toBe(T1)
    expect(localStorage.getItem(OWNER)).toBe(ME.id)
  })

  test('starts at 0 when the account has nothing for today', async () => {
    const app = phone([])
    turnOn({ [WEEK]: week(null) })
    await waitFor(() => expect(app.start).toHaveBeenCalledWith({ date: now, steps: 0 }))
  })

  test('does not start when the account could not be read', async () => {
    const app = phone()
    const { result } = turnOn({ [WEEK]: new Failure(500, 'x') })
    await waitFor(() => expect(result.current.on.isError).toBe(true))
    expect(app.start).not.toHaveBeenCalled()
  })

  test('deletes own numbers from before a deletion first', async () => {
    localStorage.setItem(OWNER, ME.id)
    const app = phone()
    turnOn({ [WEEK]: week(null), 'GET /auth/me': { user: { ...ME, steps_deleted_at: T1 } } })
    await waitFor(() => expect(app.start).toHaveBeenCalled())
    expect(app.clear.mock.invocationCallOrder[0]).toBeLessThan(app.start.mock.invocationCallOrder[0])
  })
})

describe('useStepSync', () => {
  test('saves at opening, when the app comes back, and rarely while steps arrive', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    localStorage.setItem(OWNER, ME.id)
    const app = phone()
    const { api, client, unmount } = sync()
    client.setQueryData(['activity', 'x'], [{ date: now, steps: null, checks: [] }])
    await waitFor(() => expect(api.sent(PUT)).toHaveLength(1))
    await waitFor(() => expect(client.getQueryData(['activity', 'x'])).toEqual([{ date: now, steps: 1200, checks: [] }]))
    app.walk(1201)
    app.walk(1202)
    await act(() => vi.advanceTimersByTimeAsync(170_000))
    expect(api.sent(PUT)).toHaveLength(1)
    await act(() => vi.advanceTimersByTimeAsync(15_000))
    expect(api.sent(PUT)).toHaveLength(2)
    front()
    await waitFor(() => expect(api.sent(PUT)).toHaveLength(3))
    unmount()
    expect(app.heard).toEqual([])
  })

  test('tries again after a failure', async () => {
    localStorage.setItem(OWNER, ME.id)
    phone()
    const { api } = sync(true, { [PUT]: new Failure(500, 'x') })
    await waitFor(() => expect(api.sent(PUT)).toHaveLength(1))
    front()
    await waitFor(() => expect(api.sent(PUT)).toHaveLength(2))
  })

  test('waits for the new terms, then sends', async () => {
    localStorage.setItem(OWNER, ME.id)
    const app = phone()
    const { api, client } = sync(true, { 'GET /auth/me': { user: { ...ME, terms_ok: false } } })
    await waitFor(() => expect(app.addListener).toHaveBeenCalled())
    front()
    expect(api.sent(PUT)).toEqual([])
    act(() => void client.setQueryData(['me'], ME))
    await waitFor(() => expect(api.sent(PUT)).toHaveLength(1))
  })

  test('deletes the numbers of the person before, and never sends them', async () => {
    localStorage.setItem(OWNER, 'other')
    const app = phone()
    const { api } = sync()
    await waitFor(() => expect(app.clear).toHaveBeenCalledOnce())
    await waitFor(() => expect(app.addListener).toHaveBeenCalled())
    expect(api.sent(PUT)).toEqual([])
    expect(localStorage.getItem(OWNER)).toBeNull()
  })

  test('steps deleted on the website: clears the phone, goes on from zero and then saves again', async () => {
    localStorage.setItem(OWNER, ME.id)
    localStorage.setItem(DELETED, T1)
    const app = phone()
    let deleted = T1
    const { api } = sync(true, {
      'GET /auth/me': () => ({ user: { ...ME, steps_deleted_at: deleted } }),
      [PUT]: (body: { deleted_at: string }) => (body.deleted_at === deleted ? body : new Failure(409, 'steps_deleted')),
    })
    await waitFor(() => expect(api.sent(PUT)).toHaveLength(1))
    expect(app.clear).not.toHaveBeenCalled()
    deleted = T2
    front()
    await waitFor(() => expect(app.clear).toHaveBeenCalledExactlyOnceWith({ goOn: true }))
    await waitFor(() => expect(localStorage.getItem(DELETED)).toBe(T2))
    expect(localStorage.getItem(OWNER)).toBe(ME.id)
    app.days.mockResolvedValue({ days: [{ date: now, steps: 4 }] })
    front()
    await waitFor(() => expect(api.sent(PUT).at(-1)).toEqual({ deleted_at: T2, days: [{ date: now, steps: 4 }] }))
    expect(app.clear).toHaveBeenCalledOnce()
  })

  test('a deletion is handled before the new terms are agreed to', async () => {
    localStorage.setItem(OWNER, ME.id)
    const app = phone()
    sync(true, { 'GET /auth/me': { user: { ...ME, terms_ok: false, steps_deleted_at: T1 } } })
    await waitFor(() => expect(app.clear).toHaveBeenCalledExactlyOnceWith({ goOn: true }))
  })

  test('the login ended: stops counting and keeps the numbers for their owner', async () => {
    localStorage.setItem(OWNER, ME.id)
    const app = phone()
    const { api } = sync(true, { 'GET /auth/me': new Failure(401, 'not_signed_in') })
    await waitFor(() => expect(app.stop).toHaveBeenCalledOnce())
    expect(app.clear).not.toHaveBeenCalled()
    expect(localStorage.getItem(OWNER)).toBe(ME.id)
    expect(api.sent(PUT)).toEqual([])
  })

  test('the login ends while the app is open: stops counting', async () => {
    localStorage.setItem(OWNER, ME.id)
    const app = phone()
    sync(true, { [PUT]: new Failure(401, 'not_signed_in') })
    await waitFor(() => expect(app.stop).toHaveBeenCalledOnce())
    expect(app.clear).not.toHaveBeenCalled()
  })

  test.each(['offline', new Failure(500, 'x'), new Failure(401, 'other')])('no clear answer about the login: goes on counting', async (answer) => {
    localStorage.setItem(OWNER, ME.id)
    const app = phone()
    const { api } = sync(true, { 'GET /auth/me': answer })
    await waitFor(() => expect(api.calls.length).toBeGreaterThan(0))
    await act(async () => {})
    expect(app.stop).not.toHaveBeenCalled()
  })

  test('nobody turned counting on: does not touch the phone', async () => {
    const app = phone()
    const { api } = sync(true, { 'GET /auth/me': new Failure(401, 'not_signed_in') })
    await waitFor(() => expect(api.calls).toHaveLength(1))
    await act(async () => {})
    expect(app.stop).not.toHaveBeenCalled()
  })

  test('the sample account keeps the numbers of the real person', async () => {
    localStorage.setItem(OWNER, 'real')
    const app = phone()
    const { api } = sync(true, { 'GET /auth/me': { user: { ...ME, is_demo: true } } })
    await waitFor(() => expect(api.calls).toHaveLength(1))
    await act(async () => {})
    expect(app.clear).not.toHaveBeenCalled()
    expect(localStorage.getItem(OWNER)).toBe('real')
  })

  test('the Stop button of the notification updates an open screen', async () => {
    localStorage.setItem(OWNER, ME.id)
    const app = phone()
    const { client } = sync()
    await waitFor(() => expect(app.heard.some((h) => h.event === 'status')).toBe(true))
    const renew = vi.spyOn(client, 'invalidateQueries')
    app.pressStop()
    expect(renew).toHaveBeenCalledWith({ queryKey: ['steps'] })
  })

  test('stops counting when the health answers hide steps', async () => {
    localStorage.setItem(OWNER, ME.id)
    const app = phone()
    const { api } = sync(false)
    await waitFor(() => expect(app.stop).toHaveBeenCalledOnce())
    expect(app.heard.map((h) => h.event)).not.toContain('steps')
    expect(api.sent(PUT)).toEqual([])
  })

  test('sends nothing for the sample account', async () => {
    const app = phone()
    const { api } = sync(true, { 'GET /auth/me': { user: { ...ME, is_demo: true } } })
    await waitFor(() => expect(api.calls).toHaveLength(1))
    await act(async () => {})
    expect(app.heard.map((h) => h.event)).not.toContain('steps')
    expect(api.sent(PUT)).toEqual([])
  })
})
