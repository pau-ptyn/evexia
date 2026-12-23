import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { Failure, NOTHING, open, page, serve, USER } from '../test/server'

const NEW = { 'GET /auth/me': { user: { ...USER, has_profile: false } }, 'GET /profile': page({ profile: null, access: NOTHING, target: null }) }
type U = ReturnType<typeof open>
const answer = async (user: U, question: RegExp, choice: string) => user.click(within(await screen.findByRole('group', { name: question })).getByLabelText(choice))

async function health(user: U, yes?: RegExp) {
  for (const q of [/pregnant/, /eating disorder/, /kidney/, /Does any/]) await answer(user, q, q.source === yes?.source ? 'Yes' : 'No')
}

describe('setup', () => {
  test('every health question needs an answer', async () => {
    serve(NEW)
    const user = open('/')
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    expect(screen.getAllByText('Choose yes or no.')).toHaveLength(4)
  })

  test('sends every answer once and shows the target', async () => {
    const api = serve({ ...NEW, 'PUT /profile': page() })
    const user = open('/setup')
    await health(user)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await answer(user, /goal/, 'Gain weight')
    await user.type(screen.getByLabelText('Weight now'), '58,5')
    await user.type(screen.getByLabelText('Goal weight'), '64')
    await user.type(screen.getByLabelText('Height'), '170')
    await user.type(screen.getByLabelText('Date of birth'), '1998-01-01')
    await answer(user, /^Sex/, 'Male')
    await answer(user, /active/, 'Light')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await answer(user, /Where/, 'At a gym')
    await user.selectOptions(screen.getByLabelText('Days a week'), '4')
    await answer(user, /used to exercise/, 'Beginner')
    await user.click(screen.getByRole('button', { name: 'Finish' }))
    expect(await screen.findByRole('heading', { name: 'Your daily target' })).toBeInTheDocument()
    expect(screen.getByText('About 2,640 kcal')).toBeInTheDocument()
    expect(api.sent('PUT /profile')).toEqual([{
      goal: 'gain', current_kg: 58.5, goal_kg: 64, height_cm: 170, birth_date: '1998-01-01', sex: 'male', activity: 'light', place: 'gym', days_per_week: 4, level: 'beginner',
      pregnant_or_breastfeeding: false, eating_disorder: false, kidney_disease: false, other_condition: false, doctor_ok: false,
    }])
  })

  test('never asks about weight after an eating disorder', async () => {
    const api = serve({ ...NEW, 'PUT /profile': page({ access: { ...NOTHING, plan: true }, target: null, message: 'To keep you safe.' }) })
    const user = open('/setup')
    await health(user, /eating disorder/)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByRole('heading', { name: 'About you' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Weight now')).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/calorie|kcal/)
    await user.type(screen.getByLabelText('Date of birth'), '1998-01-01')
    await answer(user, /^Sex/, 'Female')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await answer(user, /Where/, 'At a gym')
    await answer(user, /used to exercise/, 'Beginner')
    await user.click(screen.getByRole('button', { name: 'Finish' }))
    expect(await screen.findByRole('heading', { name: 'You are all set' })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/kcal|kg/)
    expect(api.sent('PUT /profile')[0]).toMatchObject({ eating_disorder: true, goal: 'maintain' })
  })

  test('a pregnant person is not asked about weight or exercise', async () => {
    serve(NEW)
    const user = open('/setup')
    await health(user, /pregnant/)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Step 2 of 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Finish' })).toBeInTheDocument()
  })

  test('under 18 stops at the birth date', async () => {
    const api = serve(NEW)
    const user = open('/setup')
    await health(user, /pregnant/)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.type(await screen.findByLabelText('Date of birth'), '2015-01-01')
    await user.click(screen.getByRole('button', { name: 'Finish' }))
    expect(screen.getByLabelText('Date of birth')).toHaveAccessibleDescription(/only for adults/)
    expect(api.sent('PUT /profile')).toHaveLength(0)
  })

  test('a goal the server refuses is shown at the goal, with every answer kept', async () => {
    serve({ ...NEW, 'PUT /profile': new Failure(422, 'underweight', 'This would mean losing weight while underweight.') })
    const user = open('/setup')
    await health(user)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await answer(user, /goal/, 'Lose weight')
    await user.type(screen.getByLabelText('Weight now'), '55')
    await user.type(screen.getByLabelText('Goal weight'), '45')
    await user.type(screen.getByLabelText('Height'), '170')
    await user.type(screen.getByLabelText('Date of birth'), '1998-01-01')
    await answer(user, /^Sex/, 'Female')
    await answer(user, /active/, 'Light')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await answer(user, /Where/, 'At a gym')
    await answer(user, /used to exercise/, 'Beginner')
    await user.click(screen.getByRole('button', { name: 'Finish' }))
    await waitFor(() => expect(screen.getByLabelText('Goal weight')).toHaveAccessibleDescription(/underweight/))
    expect(screen.getByLabelText('Weight now')).toHaveValue('55')
  })
})
