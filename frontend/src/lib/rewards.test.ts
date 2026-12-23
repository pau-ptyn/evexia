import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { blob } from '../api/client'
import { newQueryClient } from '../api/queries'
import { Failure, rewards, serve, USER } from '../test/server'
import { useDeleteCheck, useSaveCheck } from './checks'
import { pesosText, pointsText, statusText, useAskReward, useCancelReward, useDecideReward, useOwnerRequests, useQrPicture, useRewards } from './rewards'

const ASK = 'POST /rewards/requests'
const { createObjectURL, revokeObjectURL } = URL

/** The hook next to the rewards page, as on a screen. */
function open<T, P>(hook: (p: P) => T, answers = {}, initialProps?: P) {
  const api = serve(answers)
  const client = newQueryClient()
  client.setQueryData(['me'], USER)
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return { api, client, ...renderHook((p: P) => ({ page: useRewards(), it: hook(p) }), { wrapper, initialProps: initialProps as P }) }
}
const loads = (api: ReturnType<typeof serve>) => api.sent('GET /rewards').length

beforeEach(() => {
  let n = 0
  URL.createObjectURL = vi.fn(() => `blob:${++n}`)
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => void Object.assign(URL, { createObjectURL, revokeObjectURL }))

test('texts', () => {
  expect([50, 100, 1000].map(pesosText)).toEqual(['₱50', '₱100', '₱1,000'])
  expect([0, 1, 1200].map(pointsText)).toEqual(['0 points', '1 point', '1,200 points'])
  expect((['asked', 'paid', 'refused', 'cancelled'] as const).map((status) => statusText({ status }))).toEqual(['Waiting', 'Paid', 'Refused', 'Removed'])
})

test('loads the page, and nothing when it is off', async () => {
  const { result } = open(() => null)
  await waitFor(() => expect(result.current.page.data).toEqual(rewards()))
  const { api } = open(() => useOwnerRequests(false))
  await waitFor(() => expect(loads(api)).toBe(1))
  expect(api.sent('GET /rewards/owner')).toEqual([])
})

describe('asking', () => {
  const ask = { pesos: 100, photo: new Blob(['x'], { type: 'image/jpeg' }), client_id: 'c1' }

  test('sends the picture, and the same id again after a failure', async () => {
    const { api, result } = open(useAskReward, { [ASK]: 'offline' })
    await waitFor(() => expect(loads(api)).toBe(1))
    await act(() => expect(result.current.it.mutateAsync(ask)).rejects.toMatchObject({ code: 'offline' }))
    expect(loads(api)).toBe(1)
    api.set(ASK, { request: { id: 'r1' } })
    await act(async () => expect(await result.current.it.mutateAsync(ask)).toEqual({ id: 'r1' }))
    const forms = api.sent(ASK) as FormData[]
    expect(forms.map((f) => [f.get('client_id'), f.get('pesos')])).toEqual([['c1', '100'], ['c1', '100']])
    expect(forms[1].get('photo')).toBeInstanceOf(File)
    await waitFor(() => expect(loads(api)).toBe(2))
  })

  test('a conflict loads the page again, and new terms load the person again', async () => {
    const { api, client, result } = open(useAskReward, { [ASK]: new Failure(409, 'month_full') })
    await waitFor(() => expect(loads(api)).toBe(1))
    await act(() => expect(result.current.it.mutateAsync(ask)).rejects.toMatchObject({ code: 'month_full' }))
    await waitFor(() => expect(loads(api)).toBe(2))
    expect(client.getQueryState(['me'])?.isInvalidated).toBe(false)
    api.set(ASK, new Failure(403, 'terms_needed'))
    await act(() => expect(result.current.it.mutateAsync(ask)).rejects.toMatchObject({ code: 'terms_needed' }))
    expect(client.getQueryState(['me'])?.isInvalidated).toBe(true)
    expect(loads(api)).toBe(2)
  })
})

test('removing a request loads the page again, also when it was already decided', async () => {
  const { api, result } = open(useCancelReward, { 'DELETE /rewards/requests/r1': new Failure(409, 'already_decided') })
  await waitFor(() => expect(loads(api)).toBe(1))
  await act(() => expect(result.current.it.mutateAsync('r1')).rejects.toMatchObject({ code: 'already_decided' }))
  await waitFor(() => expect(loads(api)).toBe(2))
})

test('the owner decides, and the list loads again', async () => {
  const { api, result } = open(() => ({ list: useOwnerRequests(), decide: useDecideReward() }), { 'GET /rewards/owner': { requests: [{ id: 'r1' }] }, 'POST /rewards/owner/r1': { request: { id: 'r1', status: 'refused' } } })
  await waitFor(() => expect(result.current.it.list.data).toEqual([{ id: 'r1' }]))
  await act(() => result.current.it.decide.mutateAsync({ id: 'r1', decision: 'refused', note: 'Not clear' }))
  expect(api.sent('POST /rewards/owner/r1')).toEqual([{ decision: 'refused', note: 'Not clear' }])
  await waitFor(() => expect(api.sent('GET /rewards/owner')).toHaveLength(2))
})

describe('the QR picture', () => {
  const qr = { 'GET /rewards/owner/r1/qr': 'one', 'GET /rewards/owner/r2/qr': 'two' }

  test('shows the picture of this request only, and forgets it when it closes', async () => {
    const { client, result, rerender } = open(useQrPicture, qr, null as string | null)
    expect(result.current.it).toEqual({ url: null, error: null, isPending: false })
    rerender('r1')
    expect(result.current.it).toEqual({ url: null, error: null, isPending: true })
    await waitFor(() => expect(result.current.it).toEqual({ url: 'blob:1', error: null, isPending: false }))
    rerender('r2')
    expect(result.current.it.url).toBeNull()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1')
    await waitFor(() => expect(result.current.it.url).toBe('blob:2'))
    rerender(null)
    expect(result.current.it).toEqual({ url: null, error: null, isPending: false })
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:2')
    await waitFor(() => expect(client.getQueryCache().findAll({ queryKey: ['reward-qr'] }).filter((q) => q.state.data)).toEqual([]))
  })

  test('says what went wrong', async () => {
    const { result } = open(useQrPicture, { 'GET /rewards/owner/r1/qr': new Failure(404, 'not_found') }, 'r1')
    await waitFor(() => expect(result.current.it.error).toMatchObject({ status: 404, code: 'not_found' }))
    expect(result.current.it).toMatchObject({ url: null, isPending: false })
  })

  test('is fetched like every other answer', async () => {
    serve(qr)
    expect(await (await blob('/rewards/owner/r1/qr')).text()).toBe('"one"')
    expect(vi.mocked(fetch).mock.calls[0]).toEqual(['/api/rewards/owner/r1/qr', expect.objectContaining({ method: 'GET', credentials: 'same-origin' })])
    serve({ 'GET /rewards/owner/r1/qr': 'offline' })
    await expect(blob('/rewards/owner/r1/qr')).rejects.toMatchObject({ code: 'offline' })
  })
})

test('a saved or removed check changes the points', async () => {
  const { api, result } = open(() => ({ save: useSaveCheck(), remove: useDeleteCheck() }))
  await waitFor(() => expect(loads(api)).toBe(1))
  await act(() => result.current.it.save.mutateAsync({ client_id: 'c', exercise: 'squat', reps: 5, seconds: 20 }))
  await waitFor(() => expect(loads(api)).toBe(2))
  await act(() => result.current.it.remove.mutateAsync('k1'))
  await waitFor(() => expect(loads(api)).toBe(3))
})
