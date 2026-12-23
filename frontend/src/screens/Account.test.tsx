import { act, screen, waitFor } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { Failure, open, page, serve, USER, NOTHING } from '../test/server'

const signedOut = new Failure(401, 'not_signed_in')
const PASSWORD = 'long enough words'

describe('signed out', () => {
  test('the first page is Welcome', async () => {
    serve({ 'GET /auth/me': signedOut })
    open('/')
    expect(await screen.findByRole('button', { name: 'Get started' })).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/welcome')
  })

  test('the sample account opens Today', async () => {
    const api = serve({ 'GET /auth/me': signedOut, 'POST /auth/demo': { user: { ...USER, is_demo: true } } })
    const user = open('/welcome')
    await user.click(await screen.findByRole('button', { name: 'Try the sample account' }))
    expect(await screen.findByText(/This is a sample account/)).toBeInTheDocument()
    expect(api.sent('POST /auth/demo')).toHaveLength(1)
  })

  test('a wrong password keeps the form, and login goes back to the page asked for', async () => {
    const api = serve({ 'GET /auth/me': signedOut, 'POST /auth/login': new Failure(401, 'login_failed', 'The email or password is wrong.') })
    const user = open('/calendar')
    await user.type(await screen.findByLabelText('Email'), 'ana@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Hide password' })).not.toHaveAttribute('aria-pressed')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The email or password is wrong.')
    expect(screen.getByLabelText('Email')).toHaveValue('ana@example.com')
    api.set('POST /auth/login', { user: USER })
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/calendar'))
  })

  test('the reset token leaves the address and is sent once', async () => {
    const api = serve({ 'GET /auth/me': signedOut, 'POST /auth/reset': { user: USER, recovery_code: 'NEW-CODE' } })
    const user = open('/reset#token=secret')
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/reset'))
    await user.type(screen.getByLabelText('New password'), PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Set new password' }))
    expect(await screen.findByText('NEW-CODE')).toBeInTheDocument()
    expect(api.sent('POST /auth/reset')).toEqual([{ token: 'secret', new_password: PASSWORD }])
  })

  test('an old reset link is explained without signing anyone out', async () => {
    serve({ 'POST /auth/reset': new Failure(401, 'bad_reset_link', 'This link is no longer valid.') })
    const user = open('/reset#token=old')
    await user.type(await screen.findByLabelText('New password'), PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Set new password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('no longer valid')
  })

  test('the recovery code sets a new password', async () => {
    const api = serve({ 'GET /auth/me': signedOut, 'POST /auth/recover': { user: USER, recovery_code: 'NEXT' } })
    const user = open('/forgot')
    await user.type(await screen.findByLabelText('Email'), 'ana@example.com')
    await user.type(screen.getByLabelText('Recovery code'), 'OLD')
    await user.type(screen.getByLabelText('New password'), PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Set new password' }))
    expect(await screen.findByText('NEXT')).toBeInTheDocument()
    expect(api.sent('POST /auth/recover')).toEqual([{ email: 'ana@example.com', recovery_code: 'OLD', new_password: PASSWORD }])
  })
})

describe('waiting', () => {
  test('after 4 seconds it says that the server is waking up', async () => {
    vi.useFakeTimers()
    serve({ 'GET /auth/me': () => new Promise(() => {}) })
    open('/')
    expect(screen.getByText('Loading')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(4100))
    expect(screen.getByText(/Waking up the server/)).toBeInTheDocument()
  })
})

test('an unknown address says so', async () => {
  serve()
  const user = open('/nothing')
  expect(await screen.findByRole('heading', { name: 'This page does not exist' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Go to Today' }))
  expect(screen.getByTestId('where').textContent).toBe('/')
})

test('an unknown address leads signed-out people to the start page', async () => {
  serve({ 'GET /auth/me': signedOut })
  const user = open('/nothing')
  await user.click(await screen.findByRole('button', { name: 'Go to the start page' }))
  expect(await screen.findByRole('button', { name: 'Get started' })).toBeInTheDocument()
})

test('About hides calorie facts from people who should not see calories', async () => {
  serve({ 'GET /profile': page({ access: { ...NOTHING, plan: true }, target: null }) })
  open('/about')
  expect(await screen.findByRole('heading', { name: 'Exercise' })).toBeInTheDocument()
  expect(document.body).not.toHaveTextContent('kcal')
  expect(document.body).toHaveTextContent('Stop if something hurts')
  expect(screen.queryByRole('heading', { name: 'Steps and the camera check' })).not.toBeInTheDocument()
})

test('About explains steps and the camera check to people who can use them', async () => {
  serve()
  open('/about')
  expect(await screen.findByRole('heading', { name: 'Steps and the camera check' })).toBeInTheDocument()
  expect(document.body).toHaveTextContent('Evexia sets no step goal')
})
