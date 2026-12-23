import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { ALL, Failure, food, mealItem, month, NOTHING, open, page, PROFILE, serve, TARGET, USER } from '../test/server'
import { addFood, startMeal } from '../lib/draft'

const WEDNESDAY = '2026-12-23'
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T02:00:00Z') })
})
const rice = mealItem(food(1, 'White rice'), 150, 210)
const saved = { food_id: 1, name: 'White rice', source_label: 'USDA', grams_low: 150, grams_high: 210, kcal: rice.kcal, protein: rice.protein, carbs: rice.carbs, fat: rice.fat }
const meals = { meals: [{ id: 'm1', client_id: 'c1', date: WEDNESDAY, method: 'photo', items: [saved], total: rice }], total: rice }
const today = () => month('2026-12', WEDNESDAY).find((d) => d.date === WEDNESDAY)!

describe('Today', () => {
  test('gaining: goal, workout, meters and meals', async () => {
    serve({ 'GET /meals': meals })
    open('/')
    expect(await screen.findByRole('heading', { name: 'Wednesday 23 December' })).toHaveFocus()
    expect(document.title).toBe('Wednesday 23 December | Evexia')
    expect(screen.getByText('Gaining: 58.0 kg now, 64 kg goal')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Push day at home, 25 min' })).toBeInTheDocument()
    expect(await screen.findByText('of 2,640 kcal')).toBeInTheDocument()
    expect(screen.getByText('1 meal today')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings')
  })

  test('losing: a zone to stay in, with no praise for less', async () => {
    serve({ 'GET /meals': meals, 'GET /profile': page({ profile: { ...PROFILE, goal: 'lose', goal_kg: 50 }, target: { ...TARGET, mode: 'lose', kcal: 1800, kcal_low: 1700, kcal_high: 1900 } }) })
    open('/')
    expect(await screen.findByText('Aim for 1,700 to 1,900 kcal')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/great|well done|left/i)
  })

  test('the exercises are folded, and open with one tap', async () => {
    serve()
    const user = open('/')
    const fold = await screen.findByRole('button', { name: '1 exercise' })
    expect(fold).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('How to do these')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mark as done' })).toBeInTheDocument()
    await user.click(fold)
    expect(fold).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('3 x 10')).toBeInTheDocument()
    expect(screen.getByText('How to do these')).toBeInTheDocument()
  })

  test('mark as done and undo', async () => {
    const api = serve({ [`POST /plan/${WEDNESDAY}/done`]: ({ done }: { done: boolean }) => ({ day: { ...today(), state: done ? 'done' : 'today' } }) })
    const user = open('/')
    await user.click(await screen.findByRole('button', { name: 'Mark as done' }))
    expect(await screen.findByText('Done for today')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByRole('button', { name: 'Mark as done' })).toBeInTheDocument()
    expect(api.sent(`POST /plan/${WEDNESDAY}/done`)).toEqual([{ done: true }, { done: false }])
  })

  test('a workout moves to a rest day of the same week', async () => {
    const api = serve({ [`POST /plan/${WEDNESDAY}/move`]: { days: [{ ...today(), state: 'rest', title: 'Rest day', items: [] }] } })
    const user = open('/')
    await user.click(await screen.findByRole('button', { name: '1 exercise' }))
    await user.click(screen.getByRole('button', { name: 'Move to another day' }))
    expect(within(screen.getByRole('group', { name: 'Choose a rest day' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Sat 26', 'Sun 27'])
    await user.click(screen.getByRole('button', { name: 'Sat 26' }))
    expect(await screen.findByRole('heading', { name: 'Rest day' })).toHaveFocus()
    expect(screen.getByText('Moved to Saturday 26 December')).toHaveAttribute('role', 'status')
    expect(api.sent(`POST /plan/${WEDNESDAY}/move`)).toEqual([{ to: '2026-12-26' }])
  })

  test('an eating disorder hides food, weight and every number about them', async () => {
    const api = serve({ 'GET /profile': page({ access: { ...NOTHING, plan: true }, target: null, message: 'To keep you safe, we do not show this.' }) })
    open('/')
    expect(await screen.findByText(/To keep you safe/)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/kcal|kg|protein|photo/i)
    expect(api.calls.map((c) => c.path)).not.toContain('/meals')
  })

  test('food log without a target or plan', async () => {
    const api = serve({ 'GET /meals': meals, 'GET /profile': page({ access: { ...NOTHING, food_log: true }, target: null, message: 'We do not set targets during pregnancy.' }) })
    open('/')
    expect(await screen.findByText('1 meal today')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Take a food photo' })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/kcal|kg/)
    expect(api.calls.map((c) => c.path)).not.toContain('/calendar')
  })

  test('a very low weight: the note, weigh-ins and food stay, no target or plan', async () => {
    const low = page({ access: { ...NOTHING, food_log: true, weight: true }, target: null, message: 'Your weight is very low for your height. Please talk to a doctor soon.' })
    serve({ 'GET /meals': meals, 'GET /profile': low })
    const user = open('/')
    expect(await screen.findByText(/talk to a doctor soon/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'See my health answers' })).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/kcal|protein|exercise/)
    await user.click(screen.getByRole('link', { name: 'Calendar' }))
    expect(await screen.findByText(/talk to a doctor soon/)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/health answers/)
    await user.click(screen.getByRole('link', { name: 'Progress' }))
    expect(await screen.findByText(/talk to a doctor soon/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save weight' })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/target|kcal|This week/)
  })

  test('a doctor note also shows next to a target', async () => {
    serve({ 'GET /meals': meals, 'GET /profile': page({ message: 'Your recent weigh-ins show a quick drop.' }) })
    open('/')
    expect(await screen.findByText(/quick drop/)).toBeInTheDocument()
    expect(await screen.findByText('of 2,640 kcal')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'See my health answers' })).not.toBeInTheDocument()
  })

  test('removing a meal asks first', async () => {
    const api = serve({ 'GET /meals': meals })
    const user = open('/')
    await user.click(await screen.findByText('1 meal today'))
    await user.click(screen.getByRole('button', { name: 'Remove White rice' }))
    expect(api.sent('DELETE /meals/m1')).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(screen.getByRole('button', { name: 'Remove White rice' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Remove White rice' }))
    await user.click(screen.getByRole('button', { name: 'Remove meal' }))
    await waitFor(() => expect(api.sent('DELETE /meals/m1')).toHaveLength(1))
  })

  test('the focus stays on the page after a meal is removed', async () => {
    const two = { ...meals, meals: [...meals.meals, { ...meals.meals[0], id: 'm2', items: [{ ...saved, name: 'Fried egg' }] }] }
    const api = serve({ 'GET /meals': two })
    const user = open('/')
    const remove = async (name: string, left: object) => {
      await user.click(await screen.findByRole('button', { name: `Remove ${name}` }))
      api.set('GET /meals', left)
      await user.click(screen.getByRole('button', { name: 'Remove meal' }))
    }
    await user.click(await screen.findByText('2 meals today'))
    await remove('Fried egg', meals)
    await waitFor(() => expect(screen.getByText('1 meal today')).toHaveFocus())
    await remove('White rice', { ...meals, meals: [] })
    expect(await screen.findByText(/No food added today/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
  })

  test('a meal that is not saved yet can be opened again, and only then is there a link', async () => {
    serve()
    const user = open('/')
    await screen.findByRole('heading', { level: 1 })
    const link = () => screen.queryByRole('link', { name: 'Continue checking your meal' })
    expect(link()).not.toBeInTheDocument()
    act(() => startMeal('search'))
    expect(link()).not.toBeInTheDocument()
    act(() => addFood(food(1, 'White rice')))
    await user.click(link()!)
    expect(await screen.findByRole('heading', { name: 'White rice' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByRole('link', { name: 'Continue checking your meal' })).toBeInTheDocument()
  })

  test('an unsaved meal is not named to someone without a food log', async () => {
    startMeal('search')
    addFood(food(1, 'White rice'))
    serve({ 'GET /profile': page({ access: { ...NOTHING, plan: true }, target: null }) })
    open('/')
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('link', { name: /checking your meal/ })).not.toBeInTheDocument()
  })

  test('the sample account gets a calm note, not an error', async () => {
    serve({ 'GET /auth/me': { user: { ...USER, is_demo: true } }, [`POST /plan/${WEDNESDAY}/done`]: new Failure(403, 'demo_read_only', 'This is a sample account, so changes are not saved.') })
    const user = open('/')
    await user.click(await screen.findByRole('button', { name: 'Mark as done' }))
    expect(await screen.findByText(/so changes are not saved/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  test('a session that ended goes to the start page', async () => {
    serve({ 'GET /profile': new Failure(401, 'not_signed_in', 'Please log in.') })
    open('/')
    expect(await screen.findByRole('button', { name: 'I have an account' })).toBeInTheDocument()
  })

  test('a failed page can be tried again', async () => {
    const api = serve({ 'GET /profile': new Failure(400, 'odd', 'This did not work.') })
    const user = open('/')
    expect(await screen.findByRole('alert')).toHaveTextContent('This did not work.')
    expect(screen.getByRole('heading', { name: 'This page did not load' })).toHaveFocus()
    expect(document.title).toBe('This page did not load | Evexia')
    api.set('GET /profile', page({ access: ALL }))
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Wednesday 23 December' })).toBeInTheDocument()
  })

  test('a week that was never planned can be made', async () => {
    const usual = month('2026-12', WEDNESDAY).map((d) => (d.date === WEDNESDAY ? { ...d, state: 'expected', items: [] } : d))
    const api = serve({ 'GET /calendar': { days: usual }, 'PUT /profile': page() })
    const user = open('/')
    const make = await screen.findByRole('button', { name: 'Make my week' })
    api.set('GET /calendar', { days: month('2026-12', WEDNESDAY) })
    await user.click(make)
    expect(await screen.findByRole('button', { name: 'Mark as done' })).toBeInTheDocument()
    expect(api.sent('PUT /profile')).toEqual([PROFILE])
  })
})

describe('Calendar', () => {
  test('days with a saved plan open, later ones do not', async () => {
    serve()
    const user = open('/calendar')
    expect(await screen.findByRole('heading', { name: '21 to 27 December' })).toBeInTheDocument()
    const grid = screen.getByRole('table')
    expect(within(grid).getByRole('button', { name: /Wednesday 23 December, today/ })).toHaveAttribute('aria-current', 'date')
    expect(within(grid).queryByRole('button', { name: /Monday 28/ })).not.toBeInTheDocument()
    await user.click(within(grid).getByRole('button', { name: /Tuesday 15 December.*missed/ }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('14 to 20 December')
    expect(screen.getByRole('heading', { name: 'Tuesday 15 December' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark as done' })).not.toBeInTheDocument()
  })

  test('shows other months', async () => {
    serve()
    const user = open('/calendar')
    await user.click(await screen.findByRole('button', { name: 'Month after' }))
    expect(await screen.findByRole('heading', { name: 'January 2027' })).toBeInTheDocument()
  })

  test('says so when there is no plan', async () => {
    serve({ 'GET /profile': page({ access: { ...NOTHING, food_log: true }, target: null, message: 'Ask your doctor.' }) })
    open('/calendar')
    expect(await screen.findByText(/no exercise plan for you right now/)).toBeInTheDocument()
  })
})

describe('Progress', () => {
  const weights = { items: [{ date: '2026-12-15', kg: 57.4 }, { date: '2026-12-22', kg: 58 }], weekly: [{ monday: '2026-12-14', average_kg: 57.4, count: 1 }, { monday: '2026-12-21', average_kg: 58, count: 1 }] }

  test('saves a weight', async () => {
    const api = serve({ 'POST /weigh-ins': weights })
    const user = open('/progress')
    await user.click(await screen.findByRole('button', { name: 'Save weight' }))
    expect(screen.getByLabelText('Weight')).toHaveAccessibleDescription(/Enter a weight/)
    await user.type(screen.getByLabelText('Weight'), '58')
    await user.click(screen.getByRole('button', { name: 'Save weight' }))
    expect(await screen.findByText('Weight saved')).toBeInTheDocument()
    expect(api.sent('POST /weigh-ins')).toEqual([{ date: WEDNESDAY, kg: 58 }])
    expect(screen.getByRole('img', { name: /last weekly average is 58.0 kg/ })).toBeInTheDocument()
  })

  test('asks before saving a surprising weight', async () => {
    const api = serve({ 'POST /weigh-ins': new Failure(409, 'check_weight', '26 kg is 32.0 kg less than your nearest weigh-in. Is it right?') })
    const user = open('/progress')
    await user.type(await screen.findByLabelText('Weight'), '26')
    await user.click(screen.getByRole('button', { name: 'Save weight' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Is it right/)
    await user.click(screen.getByRole('button', { name: 'Yes, save 26 kg' }))
    expect(api.sent('POST /weigh-ins')).toEqual([{ date: WEDNESDAY, kg: 26 }, { date: WEDNESDAY, kg: 26, confirmed: true }])
    await user.type(screen.getByLabelText('Weight'), '{Backspace}')
    expect(screen.queryByRole('button', { name: /Yes, save/ })).not.toBeInTheDocument()
  })

  test('says the chosen day in words', async () => {
    serve()
    open('/progress')
    expect(await screen.findByLabelText('Day')).toHaveAccessibleDescription('Wednesday 23 December')
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2025-12-05' } })
    expect(screen.getByLabelText('Day')).toHaveAccessibleDescription('Friday 5 December 2025')
  })

  test('keeps a typed weight when saving fails', async () => {
    serve({ 'POST /weigh-ins': 'offline' })
    const user = open('/progress')
    await user.type(await screen.findByLabelText('Weight'), '58')
    await user.click(screen.getByRole('button', { name: 'Save weight' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/offline/)
    expect(screen.getByLabelText('Weight')).toHaveValue('58')
  })

  test('reports show only what the person may see', async () => {
    const body = { average_kg: 58, change_kg: 0.2, days_logged: 5, average_kcal_low: 1640, average_kcal_high: 2010, average_protein: 74, workouts_done: 3, workouts_planned: 4, reason: 'Good pace.' }
    serve({ 'GET /profile': page({ access: { ...NOTHING, plan: true }, target: null }), 'GET /progress': { week: { done: 1, planned: 4, cardio_minutes: 20, strength_days: 1 }, reports: [{ monday: '2026-12-14', body }] } })
    open('/progress')
    expect(await screen.findByText('3 of 4')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/kcal|kg|protein|Good pace/)
  })
})
