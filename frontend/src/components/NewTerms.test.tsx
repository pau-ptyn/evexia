import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { newQueryClient, useMe } from '../api/queries'
import { TERMS, TERMS_TEXT, versionText } from '../lib/terms'
import { Failure, serve, USER } from '../test/server'
import { NewTermsQuestion } from './NewTerms'

const OLD = { ...USER, terms_ok: false }

/** Asks only while the person has not agreed, like the screens do. */
function Asks({ onLater }: { onLater: () => void }) {
  const me = useMe()
  if (!me.data) return null
  return me.data.terms_ok ? <p>All agreed</p> : <NewTermsQuestion onLater={onLater} />
}

async function show(answers: Record<string, unknown> = {}) {
  const api = serve({ 'GET /auth/me': { user: OLD }, 'POST /auth/terms': { user: USER }, ...answers })
  const onLater = vi.fn()
  render(<QueryClientProvider client={newQueryClient()}><Asks onLater={onLater} /></QueryClientProvider>)
  await screen.findByRole('heading', { name: 'The terms have changed' })
  return { api, onLater, user: userEvent.setup() }
}
const tick = () => screen.getByLabelText('I agree to the terms and the privacy notice')
const agree = () => screen.getByRole('button', { name: 'Agree' })

test('shows the version and what is said about steps, the camera and rewards', async () => {
  await show()
  expect(screen.getByText(new RegExp(versionText))).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Steps and the camera check' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Points and rewards' })).toBeInTheDocument()
  expect(screen.getByText(/Points are not money/)).toBeInTheDocument()
  expect(tick()).not.toBeChecked()
})

test('what is new comes first, and only once', async () => {
  await show()
  const titles = screen.getAllByRole('heading').map((h) => h.textContent)
  expect(titles.slice(0, 4)).toEqual(['The terms have changed', 'What is new', 'Steps and the camera check', 'Points and rewards'])
  expect(titles).toHaveLength(TERMS_TEXT.length + 2)
  expect(new Set(titles).size).toBe(titles.length)
})

test('agreeing sends the version, and the question goes away', async () => {
  const { api, onLater, user } = await show()
  await user.click(tick())
  await user.click(agree())
  expect(await screen.findByText('All agreed')).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'The terms have changed' })).not.toBeInTheDocument()
  expect(api.sent('POST /auth/terms')).toEqual([{ terms: TERMS }])
  expect(onLater).not.toHaveBeenCalled()
})

test('without the tick nothing is sent, and it says what to do', async () => {
  const { api, user } = await show()
  await user.click(agree())
  expect(screen.getByText('Please tick this box, or choose Not now.')).toBeInTheDocument()
  expect(tick()).toHaveFocus()
  expect(api.sent('POST /auth/terms')).toEqual([])
  await user.click(agree())
  expect(tick()).toHaveFocus()
  await user.click(tick())
  expect(screen.queryByText('Please tick this box, or choose Not now.')).not.toBeInTheDocument()
})

test('Not now only calls onLater', async () => {
  const { api, onLater, user } = await show()
  await user.click(screen.getByRole('button', { name: 'Not now' }))
  expect(onLater).toHaveBeenCalledOnce()
  expect(api.sent('POST /auth/terms')).toEqual([])
})

test('an error is shown, the question stays, and it can be tried again', async () => {
  const { api, user } = await show({ 'POST /auth/terms': new Failure(400, 'x', 'That did not work.') })
  await user.click(tick())
  await user.click(agree())
  expect(await screen.findByRole('alert')).toHaveTextContent('That did not work.')
  expect(tick()).toBeChecked()
  api.set('POST /auth/terms', { user: USER })
  await waitFor(() => expect(agree()).toBeEnabled())
  await user.click(agree())
  expect(await screen.findByText('All agreed')).toBeInTheDocument()
})
