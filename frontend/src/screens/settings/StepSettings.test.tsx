import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { newQueryClient, useMe } from '../../api/queries'
import type { User } from '../../api/types'
import { Failure, serve, USER } from '../../test/server'
import { StepSettings } from './StepSettings'

const ME: User = { ...USER, terms_ok: true }
const OWNER = 'evexia-steps-owner'

function phone({ allows = true, supported = true, on = false } = {}) {
  let now = { supported, allowed: on, on }
  const Steps = {
    status: vi.fn(async () => now),
    start: vi.fn(async () => (now = { supported, allowed: allows, on: allows })),
    stop: vi.fn(async () => void (now = { ...now, on: false })),
    clear: vi.fn(async () => void (now = { ...now, on: false })),
  }
  vi.stubGlobal('Capacitor', { isNativePlatform: () => true, Plugins: { Steps } })
  return Steps
}
function show(user = ME, answers = {}) {
  const api = serve(answers)
  render(<QueryClientProvider client={newQueryClient()}><MemoryRouter><StepSettings user={user} /></MemoryRouter></QueryClientProvider>)
  return { api, user: userEvent.setup() }
}
const says = (word: string) => waitFor(() => expect(screen.getByText(/Step counting is/)).toHaveTextContent(`Step counting is ${word}.`))
const button = (name: string) => screen.getByRole('button', { name })
afterEach(() => localStorage.clear())

describe('StepSettings', () => {
  test('explains first, and asks Android only after Turn on', async () => {
    const app = phone()
    const { user } = show()
    await says('off')
    expect(screen.getByText(/Android shows a notification if you allow it. You can always turn counting off here./)).toBeVisible()
    expect(screen.getByText('Your phone keeps the last days. Only the number of steps for each day is saved to your account.')).toBeVisible()
    expect(screen.getByText(/Android may ask you to allow/)).toBeVisible()
    expect(app.start).not.toHaveBeenCalled()
    await user.click(button('Turn on'))
    await says('on')
    expect(localStorage.getItem(OWNER)).toBe(ME.id)
    await user.click(button('Turn off'))
    await says('off')
    expect(app.stop).toHaveBeenCalledOnce()
    expect(app.clear).not.toHaveBeenCalled()
  })

  test('a refusal tells how to allow it', async () => {
    phone({ allows: false })
    const { user } = show()
    await says('off')
    expect(screen.queryByText(/Open Permissions/)).toBeNull()
    await user.click(button('Turn on'))
    expect(await screen.findByText(/Open Permissions, then Physical activity/)).toBeVisible()
    expect(button('Turn on')).toBeVisible()
  })

  test('deletes the numbers of the person before when turned on', async () => {
    localStorage.setItem(OWNER, 'other')
    const app = phone()
    const { user } = show()
    await user.click(await screen.findByRole('button', { name: 'Turn on' }))
    await waitFor(() => expect(app.start).toHaveBeenCalled())
    expect(app.clear.mock.invocationCallOrder[0]).toBeLessThan(app.start.mock.invocationCallOrder[0])
  })

  test('old terms: asks for them instead of Turn on', async () => {
    phone()
    const { user } = show({ ...ME, terms_ok: false })
    expect(await screen.findByRole('region', { name: 'New terms' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Turn on' })).toBeNull()
    await user.click(button('Not now'))
    expect(screen.queryByRole('region', { name: 'New terms' })).toBeNull()
    expect(button('Read the new terms')).toHaveFocus()
    await user.click(button('Read the new terms'))
    expect(screen.getByRole('region', { name: 'New terms' })).toBeVisible()
    expect(screen.getByRole('group', { name: 'New terms to read' })).toHaveFocus()
  })

  test('opening the page does not move the focus', async () => {
    phone()
    show({ ...ME, terms_ok: false })
    await screen.findByRole('region', { name: 'New terms' })
    expect(document.body).toHaveFocus()
  })

  test.each([true, false])('after Agree the focus is on the status (counting: %s)', async (on) => {
    phone({ on })
    serve({ 'GET /auth/me': { user: { ...ME, terms_ok: false } }, 'POST /auth/terms': { user: ME } })
    function Page() {
      const me = useMe().data
      return me ? <StepSettings user={me} /> : null
    }
    render(<QueryClientProvider client={newQueryClient()}><MemoryRouter><Page /></MemoryRouter></QueryClientProvider>)
    const user = userEvent.setup()
    await user.click(await screen.findByLabelText(/I agree/))
    await user.click(button('Agree'))
    await waitFor(() => expect(screen.getByText(/Step counting is/)).toHaveFocus())
    expect(screen.queryByRole('region', { name: 'New terms' })).toBeNull()
  })

  test('old terms: turning off still works', async () => {
    const app = phone({ on: true })
    const { user } = show({ ...ME, terms_ok: false })
    await user.click(await screen.findByRole('button', { name: 'Turn off' }))
    await says('off')
    expect(app.stop).toHaveBeenCalledOnce()
  })

  test('says when steps cannot be counted here', async () => {
    show()
    expect(screen.getByText(/The website cannot count steps/)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Turn on' })).toBeNull()
  })
  test('says when there is no sensor', async () => {
    phone({ supported: false })
    show()
    expect(await screen.findByText(/no step sensor/)).toBeVisible()
  })
  test('the sample account can change nothing', () => {
    phone()
    show({ ...ME, is_demo: true })
    expect(screen.getByText(/sample account/)).toBeVisible()
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('Delete my steps', () => {
  const DELETE = 'DELETE /activity/steps'

  test('asks first, then deletes on the phone and in the account', async () => {
    localStorage.setItem(OWNER, ME.id)
    const app = phone({ on: true })
    const { api, user } = show()
    await says('on')
    await user.click(button('Delete my steps'))
    await user.click(button('Keep my steps'))
    expect(app.clear).not.toHaveBeenCalled()
    await user.click(button('Delete my steps'))
    expect(screen.getByText('Delete all your steps, on this phone and in your account? This cannot be undone.')).toBeVisible()
    const said = screen.getByRole('status', { name: 'Deleting steps' })
    expect(said).toBeEmptyDOMElement()
    await user.click(button('Delete for good'))
    await waitFor(() => expect(said).toHaveTextContent('Deleted'))
    expect(said).toBeInTheDocument() // the same element, so screen readers hear the change
    expect(app.clear).toHaveBeenCalledOnce()
    expect(api.sent(DELETE)).toHaveLength(1)
    expect(localStorage.getItem(OWNER)).toBeNull()
    await says('off')
  })

  test('the website asks only about the account', async () => {
    const { user } = show()
    await user.click(button('Delete my steps'))
    expect(screen.getByText('Delete all steps in your account? This cannot be undone.')).toBeVisible()
    expect(document.body).not.toHaveTextContent(/this phone/)
  })

  test('does not say Deleted when the phone or the server fails', async () => {
    const app = phone()
    app.clear.mockRejectedValueOnce(new Error('no'))
    const { api, user } = show(ME, { [DELETE]: new Failure(500, 'x') })
    await user.click(button('Delete my steps'))
    await user.click(button('Delete for good'))
    expect(await screen.findByRole('alert')).toBeVisible()
    expect(api.sent(DELETE)).toEqual([])
    await user.click(button('Delete for good'))
    await waitFor(() => expect(api.sent(DELETE)).toHaveLength(1))
    expect(await screen.findByText('Something is wrong.')).toBeVisible()
    expect(screen.queryByText('Deleted')).toBeNull()
  })
})
