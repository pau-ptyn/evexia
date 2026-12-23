import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { OwnerRequest } from '../../lib/rewards'
import { Failure, open, serve, USER, type Answer } from '../../test/server'

const DAY = { date: '2026-12-22', steps: 5200, squats: 20, push_ups: 0, plank_seconds: 75, points: 14 }
const ASKED: OwnerRequest = {
  id: 'r1', pesos: 100, points: 1000, status: 'asked', asked_at: '2026-12-23T02:05:00Z', decided_at: null, note: null, email: 'ben@example.com',
  proof: { earned: 1240, spent_before: 0, days: [DAY, ...[21, 20, 19, 18, 17, 16].map((d) => ({ ...DAY, date: `2026-12-${d}` }))] }, emailed_at: '2026-12-23T02:05:04Z', has_qr: true,
}
const OLD: OwnerRequest = { ...ASKED, id: 'r0', pesos: 50, status: 'refused', decided_at: '2026-12-10T02:00:00Z', note: 'The picture is not a QR code.', has_qr: false }
const PAID: OwnerRequest = { ...ASKED, status: 'paid', decided_at: '2026-12-24T02:00:00Z', has_qr: false }

const owner = (requests: OwnerRequest[], more: Record<string, Answer> = {}) =>
  serve({ 'GET /auth/me': { user: { ...USER, is_owner: true } }, 'GET /rewards/owner': { requests }, ...more })
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const waiting = () => screen.queryByRole('list', { name: 'Waiting for you' })

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:qr')
  URL.revokeObjectURL = vi.fn()
})

describe('Reward requests', () => {
  test('only the owner has this page, and nobody else asks the server for it', async () => {
    const api = serve()
    open('/settings/requests')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('This page does not exist')
    expect(api.sent('GET /rewards/owner')).toHaveLength(0)
  })

  test('the list of settings says how many wait', async () => {
    owner([ASKED, { ...ASKED, id: 'r2' }, OLD])
    open('/settings')
    expect(await screen.findByRole('link', { name: /Reward requests\s*2 requests wait for you/ })).toBeInTheDocument()
  })

  test('shows who, how much and the days', async () => {
    owner([ASKED, OLD])
    open('/settings/requests')
    expect(await screen.findByRole('heading', { name: '₱100 for ben@example.com' })).toBeInTheDocument()
    expect(screen.getByText(/Wednesday 23 December, 10:05.AM. Uses 1,000 points/)).toBeInTheDocument()
    expect(screen.getByText('An email about this was sent to you.')).toBeInTheDocument()
    expect(screen.getByText(/Evexia sends no money/)).toBeInTheDocument()
    const days = within(screen.getByRole('list', { name: 'Newest days with points' })).getAllByRole('listitem')
    expect(days).toHaveLength(5)
    expect(days[0]).toHaveTextContent('Tue 22 Dec 14 points 5,200 steps, 20 squats, plank 1 min 15 s')
    expect(screen.getByText('2 more days')).toBeInTheDocument()
    expect(screen.getByText('Reason: The picture is not a QR code.')).toBeInTheDocument()
  })

  test('nobody is waiting', async () => {
    owner([])
    open('/settings/requests')
    expect(await screen.findByText('Nobody is waiting.')).toBeInTheDocument()
  })

  test('the QR code loads only on press and can be hidden', async () => {
    const api = owner([ASKED], { 'GET /rewards/owner/r1/qr': 'picture' })
    const user = open('/settings/requests')
    await user.click(await screen.findByRole('button', { name: 'Show the QR code' }))
    expect(await screen.findByRole('img', { name: 'QR code of ben@example.com' })).toHaveAttribute('src', 'blob:qr')
    expect(api.sent('GET /rewards/owner/r1/qr')).toHaveLength(1)
    await user.click(button('Hide the QR code'))
    expect(screen.queryByRole('img', { name: /QR code/ })).not.toBeInTheDocument()
    expect(button('Show the QR code')).toHaveFocus()
  })

  test('paid needs a second answer, is sent once, and moves down', async () => {
    const api = owner([ASKED], { 'POST /rewards/owner/r1': { request: PAID } })
    const user = open('/settings/requests')
    await user.click(await screen.findByRole('button', { name: 'I paid it' }))
    expect(screen.getByRole('group', { name: 'Did you send ₱100 to this person?' })).toBeInTheDocument()
    expect(button('Not yet')).toHaveFocus()
    expect(api.sent('POST /rewards/owner/r1')).toHaveLength(0)
    const yes = button('Yes, I sent ₱100')
    fireEvent.click(yes, { detail: 2 })
    expect(api.sent('POST /rewards/owner/r1')).toHaveLength(0)
    fireEvent.click(yes)
    fireEvent.click(yes)
    await waitFor(() => expect(screen.getByRole('group', { name: 'What happened' })).toHaveFocus())
    expect(screen.getByRole('group', { name: 'What happened' })).toHaveTextContent('Marked as paid: ₱100 for ben@example.com')
    expect(api.sent('POST /rewards/owner/r1')).toEqual([{ decision: 'paid', note: null }])
    expect(waiting()).not.toBeInTheDocument()
    expect(screen.getByText('₱100, paid')).toBeInTheDocument()
  })

  test('Not yet gives the focus back', async () => {
    owner([ASKED])
    const user = open('/settings/requests')
    await user.click(await screen.findByRole('button', { name: 'I paid it' }))
    await user.click(button('Not yet'))
    expect(button('I paid it')).toHaveFocus()
  })

  test('refusing needs a reason', async () => {
    const api = owner([ASKED], { 'POST /rewards/owner/r1': { request: { ...PAID, status: 'refused', note: 'Not a QR code' } } })
    const user = open('/settings/requests')
    await user.click(await screen.findByRole('button', { name: 'Refuse' }))
    const reason = screen.getByLabelText('Reason')
    expect(reason).toHaveFocus()
    expect(reason).toHaveAttribute('maxlength', '200')
    await user.click(button('Refuse ₱100'))
    expect(reason).toHaveAccessibleDescription(/Write a short reason/)
    await user.type(reason, ' Not a QR code ')
    await user.click(button('Refuse ₱100'))
    expect(await screen.findByText('Reason: Not a QR code')).toBeInTheDocument()
    expect(api.sent('POST /rewards/owner/r1')).toEqual([{ decision: 'refused', note: 'Not a QR code' }])
  })

  test('says it when the person removed the request meanwhile', async () => {
    const api = owner([ASKED], { 'POST /rewards/owner/r1': new Failure(409, 'already_decided') })
    const user = open('/settings/requests')
    await user.click(await screen.findByRole('button', { name: 'I paid it' }))
    api.set('GET /rewards/owner', { requests: [{ ...ASKED, status: 'cancelled', has_qr: false }] })
    await user.click(button('Yes, I sent ₱100'))
    const box = await screen.findByRole('group', { name: 'What happened' })
    await waitFor(() => expect(box).toHaveTextContent('was removed by the person.If you sent the money, tell the person.'))
    expect(box).toHaveFocus()
    expect(waiting()).not.toBeInTheDocument()
  })

  test('a removed request can still be marked as paid', async () => {
    const api = owner([{ ...ASKED, status: 'cancelled', decided_at: '2026-12-24T01:00:00Z', has_qr: false }], { 'POST /rewards/owner/r1': { request: PAID } })
    const user = open('/settings/requests')
    await user.click(await screen.findByRole('button', { name: 'I already paid this: ₱100 for ben@example.com' }))
    expect(button('No')).toHaveFocus()
    api.set('GET /rewards/owner', { requests: [PAID] })
    await user.click(button('Yes, I sent ₱100'))
    expect(await screen.findByText('Marked as paid:')).toBeInTheDocument()
    expect(api.sent('POST /rewards/owner/r1')).toEqual([{ decision: 'paid', note: null }])
    expect(screen.queryByRole('button', { name: /I already paid this/ })).not.toBeInTheDocument()
  })

  test('offline: a decision can be sent again', async () => {
    const api = owner([ASKED], { 'POST /rewards/owner/r1': 'offline' })
    const user = open('/settings/requests')
    await user.click(await screen.findByRole('button', { name: 'I paid it' }))
    await user.click(button('Yes, I sent ₱100'))
    expect(await screen.findByText(/You are offline/)).toBeInTheDocument()
    api.set('POST /rewards/owner/r1', { request: PAID })
    await user.click(button('Yes, I sent ₱100'))
    expect(await screen.findByText('₱100, paid')).toBeInTheDocument()
  })

  test('a list that did not load can be tried again', async () => {
    const api = owner([], { 'GET /rewards/owner': new Failure(400, 'broken', 'It broke.') })
    const user = open('/settings/requests')
    expect(await screen.findByText('It broke.')).toBeInTheDocument()
    api.set('GET /rewards/owner', { requests: [ASKED] })
    await user.click(button('Try again'))
    expect(await screen.findByRole('heading', { name: /₱100 for/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })
})
