import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { newQueryClient } from '../api/queries'
import { today, weekOf } from '../lib/dates'
import { ALL, Failure, serve, USER } from '../test/server'
import { ChecksToday } from './ChecksToday'

const date = today()
const WEEK = `GET /activity/week/${weekOf(date)[0]}`
const squats = { id: 'a', exercise: 'squat', reps: 12, seconds: 45, at: '2026-12-23T02:05:00Z' }
const pushUp = { id: 'b', exercise: 'push_up', reps: 1, seconds: 60, at: '2026-12-23T10:30:00Z' }
const week = (checks: unknown[]) => ({ days: weekOf(date).map((d) => ({ date: d, steps: null, checks: d === date ? checks : [{ ...squats, id: d, reps: 99 }] })) })

function show(answers: Record<string, unknown>, { activity = true, is_demo = false } = {}) {
  const api = serve(answers)
  const { container } = render(
    <QueryClientProvider client={newQueryClient()}>
      <MemoryRouter><ChecksToday user={{ ...USER, terms_ok: true, is_demo }} access={{ ...ALL, activity }} /></MemoryRouter>
    </QueryClientProvider>,
  )
  return { api, container, user: userEvent.setup() }
}

test("has the link and only today's checks, with Manila time", async () => {
  show({ [WEEK]: week([squats, pushUp]) })
  expect(screen.getByRole('link', { name: 'Check an exercise with the camera' })).toHaveAttribute('href', '/check-exercise')
  expect((await screen.findAllByRole('listitem')).map((li) => li.querySelector('p')!.textContent!.replace(/\s/g, ' '))).toEqual(['12 squats in 45 seconds, 10:05 AM', '1 push-up in 1 min, 6:30 PM'])
})

test('removing asks first, and Keep it changes nothing', async () => {
  const { api, user } = show({ [WEEK]: week([squats, pushUp]) })
  await user.click(await screen.findByRole('button', { name: /Remove 12 squats/ }))
  await user.click(screen.getByRole('button', { name: 'Keep it' }))
  expect(screen.getByRole('button', { name: /Remove 12 squats/ })).toHaveFocus()
  expect(api.sent('DELETE /activity/checks/a')).toHaveLength(0)
  await user.click(screen.getByRole('button', { name: /Remove 12 squats/ }))
  api.set(WEEK, week([pushUp]))
  await user.click(screen.getByRole('button', { name: 'Remove check' }))
  await waitFor(() => expect(screen.queryByText('12 squats')).not.toBeInTheDocument())
  expect(screen.getByText('1 push-up')).toBeInTheDocument()
  expect(api.sent('DELETE /activity/checks/a')).toHaveLength(1)
})

test('after Remove it says so, and focus goes to the camera link', async () => {
  const { api, user } = show({ [WEEK]: week([squats, pushUp]), 'DELETE /activity/checks/a': {}, 'DELETE /activity/checks/b': {} })
  const status = screen.getByRole('status')
  expect(status).toBeEmptyDOMElement()
  await user.click(await screen.findByRole('button', { name: /Remove 12 squats/ }))
  api.set(WEEK, week([pushUp]))
  await user.click(screen.getByRole('button', { name: 'Remove check' }))
  await waitFor(() => expect(status).toHaveTextContent('Removed'))
  expect(screen.getByRole('link', { name: 'Check an exercise with the camera' })).toHaveFocus()
  // Empty again, so that the next one is read too.
  await user.click(screen.getByRole('button', { name: /Remove 1 push-up/ }))
  expect(status).toBeEmptyDOMElement()
  api.set(WEEK, week([]))
  await user.click(screen.getByRole('button', { name: 'Remove check' }))
  await waitFor(() => expect(status).toHaveTextContent('Removed'))
})

test('when the week does not load there is one soft line, and Steps has the button', async () => {
  show({ [WEEK]: new Failure(403, 'x', 'No.') })
  expect(await screen.findByText(/^Your saved checks did not load/, {}, { timeout: 5000 })).toHaveClass('soft')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})

test('a failed removal says so and keeps the line', async () => {
  const { user } = show({ [WEEK]: week([squats]), 'DELETE /activity/checks/a': 'offline' })
  await user.click(await screen.findByRole('button', { name: /Remove 12 squats/ }))
  await user.click(screen.getByRole('button', { name: 'Remove check' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('offline')
  expect(screen.getByText('12 squats')).toBeInTheDocument()
})

test('the sample account only reads', async () => {
  show({ [WEEK]: week([squats]) }, { is_demo: true })
  expect(await screen.findByText('12 squats')).toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})

test('is not there without access, and asks nothing', () => {
  const { api, container } = show({}, { activity: false })
  expect(container).toBeEmptyDOMElement()
  expect(api.calls).toEqual([])
})
