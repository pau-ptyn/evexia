import { act, screen, waitFor } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { Failure, open, page, serve, USER, NOTHING } from '../test/server'

const signedOut = new Failure(401, 'not_signed_in')
const PASSWORD = 'long enough words'

describe('signed out', () => {
  test('the first page is Welcome', async () => {
    serve({ 'GET /auth/me': signedOut })
    open('/')
    expect(await screen.findByRole('button', { name: 'Sign up' })).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/welcome')
  })

  test('the sample account opens Today', async () => {
    const api = serve({ 'GET /auth/me': signedOut, 'POST /auth/demo': { user: { ...USER, is_demo: true } } })
    const user = open('/welcome')
    await user.click(await screen.findByRole('button', { name: 'Try the sample account' }))
    expect(await screen.findByText(/This is a sample account/)).toBeInTheDocument()
    expect(api.sent('POST /auth/demo')).toHaveLength(1)
  })

  test('sign up says what is wrong next to each field and sends nothing', async () => {
    const api = serve({ 'GET /auth/me': signedOut })
    const user = open('/signup')
    await user.click(await screen.findByRole('button', { name: 'Sign up' }))
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(/Enter your email/)
    expect(screen.getByLabelText('Email')).toHaveFocus()
    expect(screen.getByText(/only for adults/)).toBeInTheDocument()
    expect(api.sent('POST /auth/signup')).toHaveLength(0)
  })

  test('sign up shows the code until it is saved, then starts setup', async () => {
    const api = serve({ 'GET /auth/me': signedOut, 'POST /auth/signup': { user: { ...USER, has_profile: false }, recovery_code: 'AAAA-BBBB' } })
    const user = open('/signup')
    await user.type(await screen.findByLabelText('Email'), 'ana@example.com')
    await user.type(screen.getByLabelText('Password'), PASSWORD)
    await user.type(screen.getByLabelText('Invite code'), 'CODE')
    await user.click(screen.getByLabelText('I am 18 or older'))
    await user.click(screen.getByRole('button', { name: 'Sign up' }))
    expect(await screen.findByText('AAAA-BBBB')).toBeInTheDocument()
    expect(api.sent('POST /auth/signup')).toEqual([{ email: 'ana@example.com', password: PASSWORD, invite_code: 'CODE', is_adult: true }])
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText('AAAA-BBBB')).toBeInTheDocument()
    await user.click(screen.getByLabelText('I saved my recovery code'))
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByRole('heading', { name: 'First, your health' })).toHaveFocus()
    expect(sessionStorage.getItem('evexia-draft') ?? '').not.toContain('AAAA')
  })

  test('a used invite code is explained at its field', async () => {
    serve({ 'GET /auth/me': signedOut, 'POST /auth/signup': new Failure(403, 'bad_invite', 'This invite code is wrong or already used.') })
    const user = open('/signup')
    await user.type(await screen.findByLabelText('Email'), 'ana@example.com')
    await user.type(screen.getByLabelText('Password'), PASSWORD)
    await user.type(screen.getByLabelText('Invite code'), 'CODE')
    await user.click(screen.getByLabelText('I am 18 or older'))
    await user.click(screen.getByRole('button', { name: 'Sign up' }))
    await waitFor(() => expect(screen.getByLabelText('Invite code')).toHaveAccessibleDescription(/already used/))
  })

  test('a wrong password keeps the form, and login goes back to the page asked for', async () => {
    const api = serve({ 'GET /auth/me': signedOut, 'POST /auth/login': new Failure(401, 'login_failed', 'The email or password is wrong.') })
    const user = open('/calendar')
    await user.type(await screen.findByLabelText('Email'), 'ana@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrong')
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
  open('/nothing')
  expect(await screen.findByRole('heading', { name: 'This page does not exist' })).toBeInTheDocument()
})

test('About hides calorie facts from people who should not see calories', async () => {
  serve({ 'GET /profile': page({ access: { ...NOTHING, plan: true }, target: null }) })
  open('/about')
  expect(await screen.findByRole('heading', { name: 'Exercise' })).toBeInTheDocument()
  expect(document.body).not.toHaveTextContent('kcal')
})
