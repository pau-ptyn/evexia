import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { editStart } from '../lib/start'
import { TERMS, versionText } from '../lib/terms'
import { Failure, NOTHING, open, page, serve, USER, type Answer } from '../test/server'

type U = ReturnType<typeof open>
const PASSWORD = 'long enough words'
const KEY = 'evexia-start'
const OUT = { 'GET /auth/me': new Failure(401, 'not_signed_in') }
const NEW = { user: { ...USER, has_profile: false } }
const NO_PROFILE = { 'GET /auth/me': NEW, 'GET /profile': page({ profile: null, access: NOTHING, target: null }) }
const SIGNED_UP = { 'POST /auth/signup': { ...NEW, recovery_code: 'AAAA-BBBB' } }

const where = () => screen.getByTestId('where').textContent
const press = (user: U, name: string | RegExp) => user.click(screen.getByRole('button', { name }))
const answer = async (user: U, question: RegExp, choice: string | RegExp) => user.click(within(await screen.findByRole('group', { name: question })).getByLabelText(choice))
const title = (name: string) => screen.findByRole('heading', { level: 1, name })

async function goal(user: U, which = 'Gain weight') {
  await answer(user, /goal/, which)
  await press(user, 'Next')
}
async function health(user: U, yes?: RegExp, sex = 'Male') {
  await title('Your health')
  await answer(user, /^Sex/, sex)
  for (const q of [...(sex === 'Female' ? [/pregnant/] : []), /eating disorder/, /kidney/, /Does any/]) await answer(user, q, q.source === yes?.source ? 'Yes' : 'No')
  await press(user, 'Next')
}
async function born(user: U, date: string) {
  const [year, month, day] = date.split('-')
  const box = within(await screen.findByRole('group', { name: 'Date of birth' }))
  await user.selectOptions(box.getByLabelText('Month'), String(Number(month)))
  await user.clear(box.getByLabelText('Day'))
  await user.type(box.getByLabelText('Day'), String(Number(day)))
  await user.clear(box.getByLabelText('Year'))
  await user.type(box.getByLabelText('Year'), year)
}
async function body(user: U, now = '58', wanted = '64') {
  await title('Your body and goal')
  await user.type(screen.getByLabelText('Weight now'), now)
  await user.type(screen.getByLabelText('Goal weight'), wanted)
  await user.type(screen.getByLabelText('Height'), '170')
  await born(user, '1998-01-01')
  await answer(user, /active/, 'Light')
  await press(user, 'Next')
}
async function exercise(user: U, button = 'Next') {
  await title('Your exercise')
  await answer(user, /Where/, 'At a gym')
  await user.selectOptions(screen.getByLabelText('Days a week'), '4')
  await answer(user, /used to exercise/, 'Beginner')
  await press(user, button)
}
async function terms(user: U) {
  await title('Terms and privacy')
  await user.click(screen.getByLabelText('I am 18 or older'))
  await user.click(screen.getByLabelText('I agree to the terms and the privacy notice'))
  await press(user, 'Continue')
}
async function account(user: U) {
  await title('Make your account')
  await user.type(screen.getByLabelText('Email'), 'ana@example.com')
  await user.type(screen.getByLabelText('Password'), PASSWORD)
  await user.type(screen.getByLabelText('Invite code'), 'CODE')
  await press(user, 'Make my account')
}
async function saveCode(user: U) {
  await screen.findByText('AAAA-BBBB')
  await user.click(screen.getByLabelText('I saved my recovery code'))
  await press(user, 'Continue')
}
async function choices(user: U) {
  await goal(user)
  await health(user)
  await body(user)
  await exercise(user)
}
const PROFILE_SENT = {
  goal: 'gain', current_kg: 58, goal_kg: 64, height_cm: 170, birth_date: '1998-01-01', sex: 'male', activity: 'light', place: 'gym', days_per_week: 4, level: 'beginner',
  pregnant_or_breastfeeding: false, eating_disorder: false, kidney_disease: false, other_condition: false, doctor_ok: false,
}
/** All choices and terms done, now at the account page. */
async function toAccount(more: Record<string, Answer> = {}) {
  const api = serve({ ...OUT, ...SIGNED_UP, 'PUT /profile': page(), ...more })
  const user = open('/start')
  await choices(user)
  await terms(user)
  return { api, user }
}

describe('start, in order', () => {
  test('get started, choices, terms, account, code, plan', async () => {
    const api = serve({ ...OUT, ...SIGNED_UP, 'PUT /profile': page() })
    const user = open('/')
    expect(await screen.findByText(/needs an invite code from the owner/)).toBeInTheDocument()
    await press(user, 'Get started')
    expect(await screen.findByText('Step 1 of 4')).toBeInTheDocument()
    await goal(user)
    expect(screen.getByText('Step 2 of 4')).toBeInTheDocument()
    expect(screen.getByText('Your answers stay on this device until you make an account.')).toBeInTheDocument()
    await health(user)
    await body(user)
    expect(screen.getByText('Step 4 of 4')).toBeInTheDocument()
    await exercise(user)
    await terms(user)
    expect(api.calls.every((c) => c.method === 'GET')).toBe(true)
    await account(user)
    await screen.findByText('AAAA-BBBB')
    expect(api.sent('POST /auth/signup')).toEqual([{ email: 'ana@example.com', password: PASSWORD, invite_code: 'CODE', is_adult: true, terms: TERMS }])
    expect(sessionStorage.getItem(KEY)).not.toMatch(/long enough|AAAA|CODE|ana@/)
    expect(localStorage).toHaveLength(0)
    await saveCode(user)
    expect(await title('Your plan')).toBeInTheDocument()
    expect(screen.getByText('About 2,640 kcal')).toBeInTheDocument()
    expect(api.sent('PUT /profile')).toEqual([PROFILE_SENT])
    expect(sessionStorage.getItem(KEY)).toBeNull()
  })

  test('nothing is chosen for the person', async () => {
    serve(OUT)
    const user = open('/start')
    await title('Your goal')
    await press(user, 'Next')
    expect(screen.getByText('Choose a goal.')).toBeInTheDocument()
    await goal(user)
    await press(user, 'Next')
    expect(screen.getAllByText('Choose yes or no.')).toHaveLength(3)
    expect(screen.queryByRole('group', { name: /pregnant/ })).toBeNull()
    expect(within(screen.getByRole('group', { name: /^Sex/ })).getByText('Choose one.')).toBeInTheDocument()
    await health(user)
    await body(user)
    await press(user, 'Next')
    expect(screen.getByLabelText('Days a week')).toHaveAccessibleDescription(/Choose the number of days/)
  })

  test('Back shows the answer that was given', async () => {
    serve(OUT)
    const user = open('/start')
    await goal(user, 'Lose weight')
    await title('Your health')
    await press(user, 'Back')
    expect(await screen.findByLabelText('Lose weight')).toBeChecked()
  })

  test('a reload in the middle keeps the step and the answers', async () => {
    serve(OUT)
    const user = open('/start')
    await goal(user)
    await health(user)
    await user.type(await screen.findByLabelText('Weight now'), '58.')
    cleanup()
    open('/start?step=3')
    expect(await screen.findByLabelText('Weight now')).toHaveValue('58.')
  })

  test('a later step opens the first one that is missing', async () => {
    serve(OUT)
    open('/start?step=4')
    expect(await title('Your goal')).toBeInTheDocument()
  })

  test('the welcome page can continue or start over', async () => {
    serve(OUT)
    const user = open('/start')
    await goal(user)
    cleanup()
    const again = open('/welcome')
    await again.click(await screen.findByRole('button', { name: 'Continue' }))
    expect(await title('Your health')).toBeInTheDocument()
    cleanup()
    const over = open('/welcome')
    await over.click(await screen.findByRole('button', { name: 'Start over' }))
    expect(await screen.findByLabelText('Gain weight')).not.toBeChecked()
    expect(sessionStorage.getItem(KEY)).toBeNull()
  })
})

describe('safety rules', () => {
  test('after an eating disorder the goal and weight are never shown again', async () => {
    const api = serve({ ...OUT, ...SIGNED_UP, 'PUT /profile': page({ access: { ...NOTHING, plan: true }, target: null, message: 'To keep you safe.' }) })
    const user = open('/start')
    await goal(user, 'Lose weight')
    await health(user, /eating disorder/)
    await title('About you')
    expect(document.body).not.toHaveTextContent(/kcal|calorie|kg|lose weight/i)
    expect(sessionStorage.getItem(KEY)).not.toContain('"lose"')
    await born(user, '1998-01-01')
    await press(user, 'Next')
    await exercise(user)
    await terms(user)
    await account(user)
    await saveCode(user)
    expect(await title('Your plan')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/kcal|kg/)
    expect(api.sent('PUT /profile')[0]).toMatchObject({ eating_disorder: true, goal: 'maintain' })
  })

  test('changing that answer asks for a goal again', async () => {
    serve(OUT)
    const user = open('/start')
    await goal(user)
    await health(user, /eating disorder/)
    await title('About you')
    await press(user, 'Back')
    await answer(user, /eating disorder/, 'No')
    await press(user, 'Next')
    expect(await title('Your goal')).toBeInTheDocument()
    expect(screen.getByLabelText('Gain weight')).not.toBeChecked()
  })

  test('only a woman is asked about pregnancy, also after a change', async () => {
    serve(OUT)
    const user = open('/start')
    await goal(user)
    await title('Your health')
    await answer(user, /^Sex/, 'Male')
    expect(screen.queryByRole('group', { name: /pregnant/ })).toBeNull()
    await health(user)
    await title('Your body and goal')
    await press(user, 'Back')
    await answer(user, /^Sex/, 'Female')
    await press(user, 'Next')
    expect(within(screen.getByRole('group', { name: /pregnant/ })).getByText('Choose yes or no.')).toBeInTheDocument()
  })

  test('a day that does not exist is refused', async () => {
    serve(OUT)
    const user = open('/start')
    await goal(user)
    await health(user)
    await title('Your body and goal')
    await born(user, '1998-02-31')
    expect(screen.getByText(/This day does not exist/)).toBeInTheDocument()
    expect(screen.getByLabelText('Year')).toHaveAccessibleDescription(/does not exist/)
  })

  test('a pregnant person is not asked about weight or exercise', async () => {
    serve(OUT)
    const user = open('/start')
    await goal(user)
    await health(user, /pregnant/, 'Female')
    expect(await screen.findByText('Step 3 of 3')).toBeInTheDocument()
    await born(user, '1998-01-01')
    await press(user, 'Next')
    expect(await title('Terms and privacy')).toBeInTheDocument()
  })

  test('under 18 stops at once and keeps nothing', async () => {
    const api = serve(OUT)
    const user = open('/start')
    await goal(user)
    await health(user)
    await born(user, '2015-01-01')
    await press(user, 'Next')
    expect(await title('Evexia is only for adults')).toBeInTheDocument()
    expect(sessionStorage.getItem(KEY)).toBeNull()
    expect(api.calls.every((c) => c.method === 'GET')).toBe(true)
    await press(user, 'Go to the start page')
    expect(await screen.findByRole('button', { name: 'Get started' })).toBeInTheDocument()
  })
})

describe('terms', () => {
  test('both boxes start empty and both are needed', async () => {
    serve(OUT)
    const user = open('/start')
    await choices(user)
    await title('Terms and privacy')
    expect(screen.getByText(versionText)).toBeInTheDocument()
    expect(screen.getByLabelText('I am 18 or older')).not.toBeChecked()
    await user.click(screen.getByLabelText('I am 18 or older'))
    await press(user, 'Continue')
    expect(where()).toBe('/start/terms')
    expect(screen.getByText('Please agree before you make an account.')).toBeInTheDocument()
  })

  test('can be read by everyone', async () => {
    serve(OUT)
    open('/terms')
    expect(await title('Terms and privacy')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  test('the message of a choice is read with it', async () => {
    serve(OUT)
    const user = open('/start')
    await title('Your goal')
    await press(user, 'Next')
    expect(screen.getByLabelText('Gain weight')).toHaveFocus()
    expect(screen.getByLabelText('Gain weight')).toHaveAccessibleDescription(/Eat a little more.*Choose a goal\./)
  })

  test('are not open before the choices are done', async () => {
    serve(OUT)
    open('/start/terms')
    expect(await title('Your goal')).toBeInTheDocument()
  })

  test('an old version is asked again', async () => {
    await toAccount()
    await title('Make your account')
    expect(JSON.parse(sessionStorage.getItem(KEY)!).agreed).toBe(TERMS)
    cleanup()
    editStart({ agreed: '2025-01-01' })
    open('/signup')
    expect(await title('Terms and privacy')).toBeInTheDocument()
    expect(screen.getByLabelText('I agree to the terms and the privacy notice')).not.toBeChecked()
  })
})

describe('changed terms', () => {
  const changed = { 'POST /auth/signup': new Failure(422, 'invalid', 'Check this.', { fields: ['terms'] }) }
  test('a browser loads the page again', async () => {
    const { user } = await toAccount(changed)
    await account(user)
    expect(await screen.findByRole('button', { name: 'Load the page again' })).toBeInTheDocument()
  })

  test('the app has to be updated', async () => {
    vi.stubGlobal('Capacitor', { isNativePlatform: () => true, Plugins: {} })
    const { user } = await toAccount(changed)
    await account(user)
    expect(await screen.findByText(/Update the Evexia app/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Load the page again' })).not.toBeInTheDocument()
  })
})

describe('account', () => {
  test('needs the choices first', async () => {
    serve(OUT)
    open('/signup')
    expect(await title('Your goal')).toBeInTheDocument()
  })

  test('a wrong invite code keeps everything', async () => {
    const { api, user } = await toAccount({ 'POST /auth/signup': new Failure(403, 'bad_invite', 'This invite code is wrong or already used.') })
    await account(user)
    await waitFor(() => expect(screen.getByLabelText('Invite code')).toHaveAccessibleDescription(/already used/))
    expect(screen.getByLabelText('Email')).toHaveValue('ana@example.com')
    expect(screen.getByLabelText('Password')).toHaveValue(PASSWORD)
    api.set('POST /auth/signup', SIGNED_UP['POST /auth/signup'])
    await press(user, 'Make my account')
    await saveCode(user)
    await title('Your plan')
    expect(api.sent('PUT /profile')).toEqual([PROFILE_SENT])
  })

  test('says what is wrong next to each field and sends nothing', async () => {
    const { api, user } = await toAccount()
    await title('Make your account')
    await press(user, 'Make my account')
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(/Enter your email/)
    expect(screen.getByLabelText('Email')).toHaveFocus()
    expect(api.sent('POST /auth/signup')).toHaveLength(0)
  })

  test('an old page offers to load again', async () => {
    const { user } = await toAccount({ 'POST /auth/signup': new Failure(422, 'invalid', 'Please check what you typed.', { fields: ['terms'] }) })
    await account(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/The terms have changed since this page was opened/)
    expect(screen.getByRole('button', { name: 'Load the page again' })).toBeInTheDocument()
  })
})

describe('saving after the account', () => {
  test('a failure keeps the answers and can be tried again', async () => {
    const { api, user } = await toAccount({ 'PUT /profile': 'offline' })
    await account(user)
    await saveCode(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/offline/)
    expect(screen.getByText(/Your account is ready/)).toBeInTheDocument()
    expect(JSON.parse(sessionStorage.getItem(KEY)!).body.current_kg).toBe('58')
    api.set('PUT /profile', page())
    await press(user, 'Try again')
    expect(await title('Your plan')).toBeInTheDocument()
    expect(api.sent('POST /auth/signup')).toHaveLength(1)
  })

  test('a goal the server refuses opens the body step, and the fix is saved', async () => {
    const { api, user } = await toAccount({ 'PUT /profile': new Failure(422, 'goal_too_high', 'We cannot plan weight gain at this weight.') })
    await account(user)
    await saveCode(user)
    await waitFor(() => expect(screen.getByLabelText('Goal weight')).toHaveAccessibleDescription(/cannot plan weight gain/))
    expect(screen.getByLabelText('Weight now')).toHaveValue('58')
    api.set('PUT /profile', page())
    await user.clear(screen.getByLabelText('Goal weight'))
    await user.type(screen.getByLabelText('Goal weight'), '60')
    await press(user, 'Next')
    await title('Your exercise')
    await press(user, 'Finish')
    expect(await title('Your plan')).toBeInTheDocument()
    expect(api.sent('PUT /profile')[1]).toMatchObject({ goal_kg: 60, place: 'gym' })
  })
})

describe('signed in without a plan', () => {
  test('gets the same choices and goes directly to the plan', async () => {
    const api = serve({ ...NO_PROFILE, 'PUT /profile': page() })
    const user = open('/')
    await goal(user)
    expect(screen.queryByText(/until you make an account/)).not.toBeInTheDocument()
    await health(user)
    await body(user)
    await exercise(user, 'Finish')
    expect(await title('Your plan')).toBeInTheDocument()
    expect(api.sent('PUT /profile')).toEqual([PROFILE_SENT])
    const week = await screen.findByRole('list', { name: 'Your first 7 days' })
    expect(within(week).getAllByRole('listitem')).toHaveLength(7)
    expect(within(week).getAllByRole('listitem')[0]).toHaveTextContent('Today')
  })

  test('a reload before Finish does not save by itself', async () => {
    const api = serve(NO_PROFILE)
    const user = open('/setup')
    await goal(user)
    await health(user)
    await body(user)
    await answer(user, /Where/, 'At a gym')
    await user.selectOptions(screen.getByLabelText('Days a week'), '4')
    await answer(user, /used to exercise/, 'Beginner')
    cleanup()
    open('/setup?step=4')
    expect(await title('Your exercise')).toBeInTheDocument()
    expect(api.sent('PUT /profile')).toHaveLength(0)
  })

  test('under 18 can log out or delete the account', async () => {
    serve(NO_PROFILE)
    const user = open('/setup')
    await goal(user)
    await health(user)
    await born(user, '2015-01-01')
    await press(user, 'Next')
    expect(await screen.findByRole('button', { name: 'Delete my account' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument()
  })
})

describe('answers of a guest are cleared', () => {
  test.each([
    ['logging in', '/login', 'Log in', { 'POST /auth/login': { user: USER } }],
    ['opening the sample account', '/welcome', 'Try the sample account', { 'POST /auth/demo': { user: { ...USER, is_demo: true } } }],
  ])('after %s', async (_, path, button, answers) => {
    serve({ ...OUT, ...answers })
    const user = open('/start')
    await goal(user)
    expect(sessionStorage.getItem(KEY)).not.toBeNull()
    cleanup()
    const next = open(path)
    if (path === '/login') {
      await next.type(await screen.findByLabelText('Email'), 'ana@example.com')
      await next.type(screen.getByLabelText('Password'), PASSWORD)
    }
    await next.click(await screen.findByRole('button', { name: button }))
    await waitFor(() => expect(where()).toBe('/'))
    expect(sessionStorage.getItem(KEY)).toBeNull()
  })
})
