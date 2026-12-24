import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { Failure, NOTHING, open, page, PROFILE, serve, TARGET, USER } from '../../test/server'

const NEXT = 'another long password'

describe('Settings', () => {
  test('lists every section', async () => {
    serve()
    open('/settings')
    const nav = await screen.findByRole('navigation', { name: 'Settings' })
    expect(within(nav).getAllByRole('link').map((l) => l.querySelector('b')!.textContent)).toEqual([
      'Goal and body', 'Exercise', 'Steps', 'Health answers', 'Telegram', 'Photo and text permission', 'Password', 'Your data', 'About the estimates', 'Terms and privacy',
    ])
  })

  test('fills in the saved date of birth', async () => {
    serve()
    open('/settings/goal')
    const box = within(await screen.findByRole('group', { name: 'Date of birth' }))
    expect(box.getByLabelText('Month')).toHaveDisplayValue('January')
    expect(box.getByLabelText('Day')).toHaveValue('1')
    expect(box.getByLabelText('Year')).toHaveValue('1998')
  })

  test('changes the goal and keeps every other answer', async () => {
    const api = serve({ 'PUT /profile': page({ target: { ...TARGET, mode: 'lose', kcal: 1900, kcal_low: 1800, kcal_high: 2000 } }) })
    const user = open('/settings/goal')
    await user.click(await screen.findByLabelText('Lose weight'))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(screen.getByLabelText('Goal weight')).toHaveAccessibleDescription(/less than 58/)
    await user.clear(screen.getByLabelText('Goal weight'))
    await user.type(screen.getByLabelText('Goal weight'), '54')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText(/Your daily target: 1,800 to 2,000 kcal a day/)).toBeInTheDocument()
    expect(api.sent('PUT /profile')).toEqual([{ ...PROFILE, goal: 'lose', goal_kg: 54 }])
  })

  test('a reached goal is saved back unchanged', async () => {
    const steady = { ...PROFILE, goal: 'maintain' as const, goal_kg: 58 }
    const api = serve({ 'GET /profile': page({ profile: steady }), 'PUT /profile': page({ profile: steady }) })
    const user = open('/settings/goal')
    expect(await screen.findByLabelText('Keep my weight')).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(api.sent('PUT /profile')).toEqual([steady]))
  })

  test('changes the exercise plan', async () => {
    const api = serve({ 'PUT /profile': page() })
    const user = open('/settings/exercise')
    await user.click(await screen.findByLabelText('At a gym'))
    await user.selectOptions(screen.getByLabelText('Days a week'), '5')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Your plan is updated from today.')).toBeInTheDocument()
    expect(api.sent('PUT /profile')).toEqual([{ ...PROFILE, place: 'gym', days_per_week: 5 }])
  })

  test('an eating disorder leaves no weight, goal or food section', async () => {
    serve({ 'GET /profile': page({ profile: { ...PROFILE, eating_disorder: true }, access: { ...NOTHING, plan: true }, target: null, message: 'To keep you safe.' }) })
    open('/settings')
    const nav = await screen.findByRole('navigation', { name: 'Settings' })
    expect(nav).not.toHaveTextContent(/Goal|Photo|kg|kcal/)
  })

  test('a changed health answer asks for weight and goal again before a target', async () => {
    const api = serve({ 'GET /profile': page({ profile: { ...PROFILE, eating_disorder: true }, access: { ...NOTHING, plan: true }, target: null }), 'PUT /profile': page() })
    const user = open('/settings/health')
    expect(await screen.findByRole('group', { name: /eating disorder/ })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/\bkg\b|kcal/)
    await user.click(within(screen.getByRole('group', { name: /eating disorder/ })).getByLabelText('No'))
    expect(screen.getByLabelText('Weight now')).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(api.sent('PUT /profile')).toHaveLength(0)
    expect(screen.getByLabelText('Weight now')).toHaveAccessibleDescription(/Enter your weight/)
  })

  test('changing to female asks about pregnancy before it is saved', async () => {
    const api = serve({ 'PUT /profile': page() })
    const user = open('/settings/health')
    await user.click(within(await screen.findByRole('group', { name: /^Sex/ })).getByLabelText('Female'))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(api.sent('PUT /profile')).toHaveLength(0)
    await user.click(within(screen.getByRole('group', { name: /pregnant/ })).getByLabelText('No'))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(api.sent('PUT /profile')).toHaveLength(1))
    expect(api.sent('PUT /profile')[0]).toMatchObject({ sex: 'female', pregnant_or_breastfeeding: false })
  })

  test('shows the version of the app', async () => {
    serve()
    open('/settings')
    expect(await screen.findByText(/^Evexia version \d+\.\d+\.\d+$/)).toBeInTheDocument()
  })

  test('a new password shows the new recovery code', async () => {
    const api = serve({ 'POST /auth/password': new Failure(403, 'wrong_password', 'That password is not right.') })
    const user = open('/settings/password')
    await user.type(await screen.findByLabelText('Password now'), 'old')
    await user.type(screen.getByLabelText('New password'), NEXT)
    await user.click(screen.getByRole('button', { name: 'Change password' }))
    await waitFor(() => expect(screen.getByLabelText('Password now')).toHaveAccessibleDescription(/not right/))
    api.set('POST /auth/password', { user: USER, recovery_code: 'FRESH' })
    await user.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByText('FRESH')).toBeInTheDocument()
    await user.click(screen.getByLabelText('I saved my recovery code'))
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
  })

  test('Telegram is explained, linked and unlinked', async () => {
    const api = serve({ 'GET /telegram': { linked: false, available: true }, 'POST /telegram/link': { url: 'https://t.me/x?start=1', expires_at: '' } })
    const user = open('/settings/telegram')
    expect(await screen.findByText(/weekly report, just after midnight on Monday, with food, exercise, your average weight/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Link Telegram' }))
    expect(await screen.findByRole('link', { name: /Open Telegram/ })).toHaveAttribute('href', 'https://t.me/x?start=1')
    expect(screen.getByRole('link', { name: /Open Telegram/ })).toHaveFocus()
    api.set('GET /telegram', { linked: true, available: true })
    await user.click(screen.getByRole('button', { name: 'I pressed Start' }))
    const unlink = await screen.findByRole('button', { name: 'Unlink Telegram' })
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
    await user.click(unlink)
    expect(await screen.findByRole('button', { name: 'Link Telegram' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
  })

  test('Telegram that is not set up has nothing to press', async () => {
    serve()
    open('/settings/telegram')
    expect(await screen.findByText(/not set up for Evexia yet/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Telegram/ })).not.toBeInTheDocument()
  })

  test('photo permission can be turned off', async () => {
    const api = serve({ 'POST /auth/ai-consent': { user: { ...USER, ai_consent: false } } })
    const user = open('/settings/photos')
    await user.click(await screen.findByRole('button', { name: 'Turn off' }))
    expect(await screen.findByRole('button', { name: 'Turn on' })).toBeInTheDocument()
    expect(api.sent('POST /auth/ai-consent')).toEqual([{ agree: false }])
  })

  test('the account is deleted only after a question and the password', async () => {
    const asked = vi.spyOn(window, 'confirm')
    const api = serve()
    const user = open('/settings/data')
    await user.click(await screen.findByRole('button', { name: 'Delete my account' }))
    const box = screen.getByRole('group', { name: 'Delete your account?' })
    await user.click(within(box).getByRole('button', { name: 'Delete for good' }))
    expect(api.sent('DELETE /auth/me')).toHaveLength(0)
    await user.type(within(box).getByLabelText('Your password'), 'my password')
    await user.click(within(box).getByRole('button', { name: 'Delete for good' }))
    expect(await screen.findByText(/all its data are deleted/)).toBeInTheDocument()
    expect(api.sent('DELETE /auth/me')).toEqual([{ password: 'my password' }])
    expect(asked).not.toHaveBeenCalled()
  })

  test('Keep my account closes the question and gives the focus back', async () => {
    serve()
    const user = open('/settings/data')
    await user.click(await screen.findByRole('button', { name: 'Delete my account' }))
    await user.click(screen.getByRole('button', { name: 'Keep my account' }))
    expect(screen.getByRole('button', { name: 'Delete my account' })).toHaveFocus()
    expect(screen.getByRole('heading', { level: 2, name: 'Download' })).toBeInTheDocument()
    expect(screen.queryByText(/that Evexia hides/)).not.toBeInTheDocument()
  })

  test('the download warns people whose calories are hidden', async () => {
    serve({ 'GET /profile': page({ access: { ...NOTHING, plan: true }, target: null }) })
    open('/settings/data')
    expect(await screen.findByText('This file can include calories, weights and meals that Evexia hides from you now.')).toBeInTheDocument()
  })

  test('a closed share sheet in the app is not called a download', async () => {
    const share = vi.fn(async () => { throw new Error('Share canceled') })
    vi.stubGlobal('Capacitor', { isNativePlatform: () => true, Plugins: { Filesystem: { writeFile: async () => ({ uri: 'file:///a' }) }, Share: { share } } })
    serve({ 'GET /auth/export': { account: {} } })
    const user = open('/settings/data')
    await user.click(await screen.findByRole('button', { name: 'Download my data' }))
    await waitFor(() => expect(share).toHaveBeenCalledOnce())
    expect(await screen.findByRole('button', { name: 'Download my data' })).toBeEnabled()
    expect(screen.queryByText('Downloaded')).not.toBeInTheDocument()
  })

  test('hidden steps can still be deleted', async () => {
    const api = serve({ 'GET /profile': page({ access: { ...NOTHING, plan: true }, target: null }) })
    const user = open('/settings/data')
    await user.click(await screen.findByRole('button', { name: 'Delete my steps' }))
    await user.click(screen.getByRole('button', { name: 'Delete for good' }))
    expect(await screen.findByText('Deleted')).toBeInTheDocument()
    expect(api.sent('DELETE /activity/steps')).toHaveLength(1)
  })

  test('"Your data" has no second place to delete steps, and none for the sample account', async () => {
    const api = serve()
    open('/settings/data')
    expect(await screen.findByRole('button', { name: 'Delete my account' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete my steps' })).not.toBeInTheDocument()
    cleanup()
    api.set('GET /auth/me', { user: { ...USER, is_demo: true } })
    api.set('GET /profile', page({ access: { ...NOTHING, plan: true }, target: null }))
    open('/settings/data')
    expect(await screen.findByText('The sample account cannot be deleted.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete my steps' })).not.toBeInTheDocument()
  })

  function phone() {
    const Steps = {
      status: async () => ({ supported: true, allowed: true, on: false }), days: async () => ({ days: [] }), stop: async () => {}, clear: vi.fn(async () => {}),
      addListener: () => ({ remove: async () => {} }),
    }
    vi.stubGlobal('Capacitor', { isNativePlatform: () => true, Plugins: { Steps, App: { addListener: () => ({ remove: async () => {} }) } } })
    return Steps
  }

  test.each([true, false])('the question before deleting the account names everything (app: %s)', async (inApp) => {
    if (inApp) phone()
    serve()
    const user = open('/settings/data')
    await user.click(await screen.findByRole('button', { name: 'Delete my account' }))
    expect(screen.getByText('Delete your account and all your meals, weights, plans, steps and camera checks? This cannot be undone.')).toBeInTheDocument()
    expect(screen.queryAllByText('If your phone counts steps, turn that off in the app first.')).toHaveLength(inApp ? 0 : 1)
  })

  test.each([true, false])('log out clears the phone, but not after the sample account (sample: %s)', async (is_demo) => {
    localStorage.setItem('evexia-steps-owner', is_demo ? 'real' : USER.id)
    const Steps = phone()
    serve({ 'GET /auth/me': { user: { ...USER, is_demo } } })
    const user = open('/settings/data')
    await user.click(await screen.findByRole('button', { name: 'Log out' }))
    expect(await screen.findByRole('button', { name: 'Try the sample account' })).toBeInTheDocument()
    expect(Steps.clear).toHaveBeenCalledTimes(is_demo ? 0 : 1)
    expect(localStorage.getItem('evexia-steps-owner')).toBe(is_demo ? 'real' : null)
    localStorage.clear()
  })

  test('log out returns to the start page', async () => {
    serve()
    const user = open('/settings/data')
    await user.click(await screen.findByRole('button', { name: 'Log out' }))
    expect(await screen.findByRole('button', { name: 'Try the sample account' })).toBeInTheDocument()
  })

  test('data downloads as a file', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x')
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    serve({ 'GET /auth/export': { account: {} } })
    const user = open('/settings/data')
    await user.click(await screen.findByRole('button', { name: 'Download my data' }))
    expect(await screen.findByText('Downloaded')).toBeInTheDocument()
    expect(click).toHaveBeenCalledOnce()
    click.mockRestore()
  })
})
