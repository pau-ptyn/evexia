import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { RewardRequest } from '../lib/rewards'
import { ALL, Failure, open, page, rewards, serve, USER } from '../test/server'

const POST = 'POST /rewards/requests'
const request = (part: Partial<RewardRequest> = {}): RewardRequest => ({ id: 'r1', pesos: 100, points: 1000, status: 'asked', asked_at: '2026-12-23T18:00:00Z', decided_at: null, note: null, ...part })
const base = rewards()
const rich = rewards({
  points: { earned: 1240, spent: 0, available: 1240, today: { steps: 5, exercise: 7, total: 12 }, week: { total: 45 } },
  rewards: base.rewards.map((r) => ({ ...r, enough: r.points <= 1240 })),
  badges: base.badges.map((b) => (b.id === 'squats_100' ? { ...b, have: 40 } : b.id === 'first_check' ? { ...b, have: 1, earned_on: '2026-12-12' } : b)),
})
const qr = (name = 'qr.png') => new File(['code'], name, { type: 'image/png' })

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:qr')
  URL.revokeObjectURL = vi.fn()
})

async function fill(user: ReturnType<typeof open>) {
  await user.click(await screen.findByRole('radio', { name: '\u20B1100' }))
  await user.upload(screen.getByTestId('qr'), qr())
  return screen.findByRole('button', { name: 'Ask for \u20B1100' })
}

describe('what the page shows', () => {
  test('points, limits, badges and rules', async () => {
    serve({ 'GET /rewards': rich })
    open('/rewards')
    expect(await screen.findByRole('heading', { level: 1, name: 'Points and rewards' })).toHaveFocus()
    const mine = screen.getByRole('region', { name: 'Your points' })
    expect(mine).toHaveTextContent('1,240 points you can use')
    expect(mine).toHaveTextContent('Today 12 of 20 points')
    expect(mine).toHaveTextContent('This week 45 of 100 points')
    const badges = within(screen.getByRole('region', { name: 'Badges' })).getAllByRole('listitem')
    expect(badges).toHaveLength(8)
    expect(badges[0]).toHaveTextContent('Earned on Saturday 12 December')
    expect(badges[1]).toHaveTextContent('100 squats in all 40 of 100')
    expect(screen.getByRole('region', { name: 'How points work' })).toHaveTextContent('1 point for every 1,000 steps, at most 8 a day')
    expect(screen.queryByRole('heading', { name: 'Your requests' })).not.toBeInTheDocument()
  })

  test('with too few points it says how many are missing, and there is nothing to send', async () => {
    serve({ 'GET /rewards': rewards({ points: { ...base.points, earned: 120, available: 120 } }) })
    open('/rewards')
    expect(await screen.findByText('You need 380 more.')).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.queryByTestId('qr')).not.toBeInTheDocument()
  })

  test('only a reward with enough points can be chosen', async () => {
    serve({ 'GET /rewards': rich })
    open('/rewards')
    expect(await screen.findByRole('radio', { name: '\u20B1100' })).toBeEnabled()
    expect(screen.getByRole('radio', { name: '\u20B1200' })).toBeDisabled()
    expect(screen.getByText('You need 760 more.')).toBeInTheDocument()
  })

  test('says why asking is closed', async () => {
    serve({ 'GET /rewards': { ...rich, can_request: false, why_not: 'All rewards of this month are used.' } })
    open('/rewards')
    expect(await screen.findByText('All rewards of this month are used.')).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  test('the sample account looks but cannot ask or remove', async () => {
    serve({
      'GET /auth/me': { user: { ...USER, is_demo: true } },
      'GET /rewards': { ...rich, can_request: false, why_not: 'The sample account cannot ask.', requests: [request()] },
    })
    open('/rewards')
    expect(await screen.findByText('The sample account cannot ask.')).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument()
  })

  test('without access there is one calm line, and nothing is asked', async () => {
    const api = serve({ 'GET /profile': page({ access: { ...ALL, activity: false } }) })
    open('/rewards')
    expect(await screen.findByText(/not available with your health answers/)).toBeInTheDocument()
    expect(api.sent('GET /rewards')).toHaveLength(0)
  })

  test('a page that did not load can be tried again', async () => {
    const api = serve({ 'GET /rewards': new Failure(400, 'odd', 'Odd.') })
    const user = open('/rewards')
    const again = await screen.findByRole('button', { name: 'Try again' })
    api.set('GET /rewards', rich)
    await user.click(again)
    expect(await screen.findByRole('heading', { name: 'Badges' })).toBeInTheDocument()
  })

  test('someone with old terms can read the new ones, and then ask', async () => {
    const api = serve({ 'GET /auth/me': { user: { ...USER, terms_ok: false } }, 'GET /rewards': { ...rich, can_request: false, why_not: 'Read the new terms first.' }, 'POST /auth/terms': { user: USER } })
    const user = open('/rewards')
    await user.click(await screen.findByRole('button', { name: 'Read the new terms' }))
    await user.click(screen.getByRole('checkbox', { name: /I agree/ }))
    api.set('GET /rewards', rich)
    await user.click(screen.getByRole('button', { name: 'Agree' }))
    expect(await screen.findByRole('radio', { name: '\u20B150' })).toBeEnabled()
  })
})

describe('asking', () => {
  test('sends the amount and the picture once, even with a double tap, and moves the focus to the answer', async () => {
    let answer: (body: unknown) => void = () => {}
    const api = serve({ 'GET /rewards': rich, [POST]: () => new Promise((done) => { answer = done }) })
    const user = open('/rewards')
    const button = await fill(user)
    expect(screen.getByRole('img', { name: 'The QR picture you chose' })).toBeInTheDocument()
    await user.dblClick(button)
    await waitFor(() => expect(api.sent(POST)).toHaveLength(1))
    expect(api.sent(POST)[0].get('pesos')).toBe('100')
    expect(api.sent(POST)[0].get('photo')).toBeInstanceOf(Blob)
    api.set('GET /rewards', { ...rich, can_request: false, why_not: 'You have an open request.', requests: [request()] })
    answer({ request: request() })
    const said = await screen.findByText('You asked for \u20B1100. The answer will show here.')
    await waitFor(() => expect(said).toHaveFocus())
    expect(await screen.findByText('You have an open request.')).toBeInTheDocument()
    expect(screen.getAllByText('Waiting')).toHaveLength(1)
    expect(screen.getByText('Asked on Thursday 24 December, 1,000 points')).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  test('a retry sends the same id, and another amount gets a new one', async () => {
    const api = serve({ 'GET /rewards': rich, [POST]: 'offline' })
    const user = open('/rewards')
    const button = await fill(user)
    await user.click(button)
    expect(await screen.findByRole('alert')).toHaveTextContent('offline')
    await user.click(button)
    await waitFor(() => expect(api.sent(POST)).toHaveLength(2))
    await screen.findByRole('alert')
    await user.click(screen.getByRole('radio', { name: '\u20B150' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ask for \u20B150' }))
    await waitFor(() => expect(api.sent(POST)).toHaveLength(3))
    const ids = api.sent(POST).map((form) => form.get('client_id'))
    expect(ids[1]).toBe(ids[0])
    expect(ids[2]).not.toBe(ids[0])
  })

  test('a picture without an amount asks for the amount', async () => {
    const api = serve({ 'GET /rewards': rich })
    const user = open('/rewards')
    await user.upload(await screen.findByTestId('qr'), qr())
    await user.click(await screen.findByRole('button', { name: 'Ask for a reward' }))
    expect(screen.getByText('Choose an amount first.')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '\u20B150' })).toHaveFocus()
    expect(api.sent(POST)).toHaveLength(0)
  })
})

describe('your requests', () => {
  test('shows the status, the day and the reason', async () => {
    serve({ 'GET /rewards': { ...rich, requests: [request({ status: 'refused', decided_at: '2026-12-24T01:00:00Z', note: 'The code was not sharp.' })] } })
    open('/rewards')
    const row = within(await screen.findByRole('region', { name: 'Your requests' })).getByRole('listitem')
    expect(row).toHaveTextContent('Refused on Thursday 24 December')
    expect(row).toHaveTextContent('Reason: The code was not sharp.')
    expect(within(row).queryByRole('button')).not.toBeInTheDocument()
  })

  test('removing asks first, then says so and keeps the focus near', async () => {
    const closed = { ...rich, can_request: false, why_not: 'You have an open request.' }
    const api = serve({ 'GET /rewards': { ...closed, requests: [request()] } })
    const user = open('/rewards')
    const remove = { name: 'Remove your request for \u20B1100' }
    await user.click(await screen.findByRole('button', remove))
    await user.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(screen.getByRole('button', remove)).toHaveFocus()
    expect(api.sent('DELETE /rewards/requests/r1')).toHaveLength(0)
    await user.click(screen.getByRole('button', remove))
    api.set('GET /rewards', { ...rich, requests: [request({ status: 'cancelled', decided_at: '2026-12-24T01:00:00Z' })] })
    await user.click(screen.getByRole('button', { name: 'Remove request' }))
    expect(await screen.findByText('Request removed. You can use its points again.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Your requests' })).toHaveFocus()
    expect(await screen.findByRole('radio', { name: '\u20B1100' })).toBeEnabled()
  })

  test('a request that was decided a moment ago says so', async () => {
    serve({ 'GET /rewards': { ...rich, can_request: false, why_not: 'You have an open request.', requests: [request()] }, 'DELETE /rewards/requests/r1': new Failure(409, 'already_decided', 'This request is already decided.') })
    const user = open('/rewards')
    await user.click(await screen.findByRole('button', { name: /^Remove your request/ }))
    await user.click(screen.getByRole('button', { name: 'Remove request' }))
    expect(await screen.findByText('This request is already decided.')).toBeInTheDocument()
  })

  test('older requests wait behind a button', async () => {
    const requests = ['a', 'b', 'c', 'd'].map((id) => request({ id, status: 'paid', decided_at: '2026-12-24T01:00:00Z' }))
    serve({ 'GET /rewards': { ...rich, requests } })
    const user = open('/rewards')
    const list = within(await screen.findByRole('region', { name: 'Your requests' }))
    expect(list.getAllByRole('listitem')).toHaveLength(3)
    await user.click(list.getByRole('button', { name: 'Show older requests' }))
    expect(list.getAllByRole('listitem')).toHaveLength(4)
  })
})
