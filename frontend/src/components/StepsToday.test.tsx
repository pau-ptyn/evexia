import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { newQueryClient } from '../api/queries'
import type { User } from '../api/types'
import { today, weekOf } from '../lib/dates'
import { useStepSync, type StepDay, type StepStatus } from '../lib/steps'
import { ALL, Failure, page, serve, USER } from '../test/server'
import { StepsToday } from './StepsToday'

const now = today()
const ME: User = { ...USER, terms_ok: true }
const WEEK = 'GET /activity/week/' + weekOf(now)[0]
const week = (steps: number | null) => ({ days: weekOf(now).map((date) => ({ date, steps: date === now ? steps : null, checks: [] })) })

function phone(status: Partial<StepStatus> = {}, days: StepDay[] = []) {
  const Steps = {
    status: async () => ({ supported: true, allowed: true, on: true, ...status }), days: async () => ({ days }), stop: async () => {}, clear: async () => {},
    addListener: () => ({ remove: async () => {} }),
  }
  vi.stubGlobal('Capacitor', { isNativePlatform: () => true, Plugins: { Steps } })
}

function Both({ user, activity }: { user: User; activity: boolean }) {
  useStepSync()
  return <StepsToday user={user} access={{ ...ALL, activity }} />
}
function show(answers = {}, user = ME, activity = true) {
  const api = serve({ [WEEK]: week(null), 'GET /profile': page({ access: { ...ALL, activity } }), 'GET /auth/me': { user }, 'PUT /activity/steps': (b: unknown) => b, ...answers })
  render(<QueryClientProvider client={newQueryClient()}><MemoryRouter><Both user={user} activity={activity} /></MemoryRouter></QueryClientProvider>)
  return api
}
const mine = () => localStorage.setItem('evexia-steps-owner', ME.id)
const noNumber = () => expect(screen.getByRole('region', { name: 'Steps today' }).textContent).not.toMatch(/\d/)
afterEach(() => localStorage.clear())

describe('StepsToday', () => {
  test('is hidden without access, and does not ask for steps', () => {
    const api = show({}, ME, false)
    expect(screen.queryByRole('region')).toBeNull()
    expect(api.calls.map((c) => c.path)).toEqual(['/auth/me'])
  })

  test('the website says it needs the app', async () => {
    show()
    expect(await screen.findByText('The website cannot count steps. The Evexia Android app can.')).toBeVisible()
    noNumber()
  })

  test('the website shows steps saved from the phone', async () => {
    show({ [WEEK]: week(3204) })
    expect(await screen.findByText('3,204')).toBeVisible()
    expect(screen.getByText('Saved from your phone.')).toBeVisible()
  })

  test.each([
    [{ supported: false }, 'This phone has no step sensor.'],
    [{ on: false }, /Step counting is off/],
    [{ allowed: false }, /Android does not let Evexia count steps/],
    [{}, 'No steps counted yet today. Keep your phone with you.'],
  ])('says so for %o', async (status, text) => {
    phone(status)
    show()
    expect(await screen.findByText(text)).toBeVisible()
    noNumber()
  })

  test('shows the higher of phone and account', async () => {
    mine()
    phone({}, [{ date: now, steps: 5310 }])
    show({ [WEEK]: week(5000) })
    expect(await screen.findByText('5,310')).toBeVisible()
    expect(screen.queryByText(/Not saved/)).toBeNull()
  })

  test('keeps the number of the phone when the server fails', async () => {
    mine()
    phone({}, [{ date: now, steps: 5310 }])
    show({ [WEEK]: new Failure(400, 'x'), 'PUT /activity/steps': new Failure(500, 'x') })
    expect(await screen.findByText('Not saved to your account yet. Evexia will try again.')).toBeVisible()
    expect(screen.getByText('5,310')).toBeVisible()
  })

  test('old terms: shows the number and where to read the new ones', async () => {
    mine()
    phone({}, [{ date: now, steps: 5310 }])
    show({}, { ...ME, terms_ok: false })
    expect(await screen.findByRole('link', { name: 'Read the new terms' })).toHaveAttribute('href', '/settings/steps')
    expect(screen.getByText('5,310')).toBeVisible()
  })

  test('never shows the steps of somebody else', async () => {
    localStorage.setItem('evexia-steps-owner', 'other')
    phone({ on: false }, [{ date: now, steps: 5310 }])
    show()
    expect(await screen.findByText(/Step counting is off/)).toBeVisible()
    noNumber()
  })

  test('without any number, a server error can be tried again', async () => {
    show({ [WEEK]: new Failure(400, 'x') })
    expect(await screen.findByRole('alert')).toHaveTextContent('Something is wrong.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible()
  })

  test('the sample account says it has none', async () => {
    phone({}, [{ date: now, steps: 5310 }])
    show({}, { ...ME, is_demo: true })
    expect(await screen.findByText(/The sample account has no steps/)).toBeVisible()
    noNumber()
  })
})
