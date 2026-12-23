import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { newQueryClient } from '../api/queries'
import { ALL, Failure, rewards, serve } from '../test/server'
import { PointsToday } from './PointsToday'

function show(answers: Record<string, unknown>, activity = true) {
  const api = serve(answers)
  const { container } = render(
    <QueryClientProvider client={newQueryClient()}>
      <MemoryRouter><PointsToday access={{ ...ALL, activity }} /></MemoryRouter>
    </QueryClientProvider>,
  )
  return { api, container }
}

test('shows the points that can be used, and the way to the page', async () => {
  const { points } = rewards()
  show({ 'GET /rewards': rewards({ points: { ...points, earned: 620, spent: 500, available: 120 } }) })
  expect(await screen.findByText('120 points')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Points and rewards' })).toHaveAttribute('href', '/rewards')
})

test('stays only a link when the points do not load', async () => {
  const { api } = show({ 'GET /rewards': new Failure(403, 'x', 'No.') })
  await waitFor(() => expect(api.sent('GET /rewards')).toHaveLength(1))
  expect(screen.getByRole('link', { name: 'Points and rewards' })).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('is not there without access, and asks nothing', () => {
  const { api, container } = show({}, false)
  expect(container).toBeEmptyDOMElement()
  expect(api.calls).toEqual([])
})
