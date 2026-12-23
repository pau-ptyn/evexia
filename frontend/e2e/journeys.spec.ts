import { expect, test, type Page } from '@playwright/test'
import { answer, backend, begin, PASSWORD, saveChecks, saveCode, visit } from './helpers.ts'

async function workout(page: Page) {
  await page.getByRole('button', { name: 'Mark as done' }).click()
  await expect(page.getByText('Done for today')).toBeVisible()
}

test('gain: sign up, photo meal, finished workout', async ({ page }) => {
  await begin(page, 'gain')
  await expect(page.getByText(/^About 2,\d{3} kcal$/)).toBeVisible()
  await page.getByRole('button', { name: 'Go to Today' }).click()
  await expect(page.getByText('Gaining: 58.0 kg now, 64 kg goal')).toBeVisible()

  await page.getByRole('button', { name: 'Take a food photo' }).click()
  await page.getByRole('button', { name: 'Yes, I agree' }).click()
  await page.getByTestId('album').setInputFiles('../docs/design/greek/greek-5-embroidery.png')
  await page.getByRole('button', { name: 'Read this photo' }).click()
  await expect(page.getByRole('heading', { name: 'Check your meal' })).toBeVisible()
  await page.getByLabel('Grams of White rice').fill('180')
  const yes = page.getByRole('button', { name: 'Yes, this is right' })
  for (let left = await yes.count(); left > 0; left--) {
    await yes.first().click()
    await expect(yes).toHaveCount(left - 1)
  }
  await page.getByRole('button', { name: 'Save meal' }).click()
  await expect(page.getByText('Meal saved')).toBeVisible()
  await expect(page.getByText('1 meal today')).toBeVisible()

  await workout(page)
  await page.reload()
  await expect(page.getByText('Done for today')).toBeVisible()
  await expect(page.getByText('1 meal today')).toBeVisible()
  await page.getByRole('link', { name: 'Progress' }).click()
  await expect(page.getByText(/^1 of \d$/)).toBeVisible()
})

test('lose: sign up, typed meal, finished workout', async ({ page }) => {
  await begin(page, 'lose')
  await expect(page.getByText(/^[\d,]+ to [\d,]+ kcal$/)).toBeVisible()
  await page.getByRole('button', { name: 'Go to Today' }).click()
  await expect(page.getByText(/^Aim for [\d,]+ to [\d,]+ kcal/)).toBeVisible()

  await page.getByRole('link', { name: 'Type it instead' }).click()
  await page.getByRole('button', { name: 'Yes, I agree' }).click()
  await page.getByLabel('What did you eat?').fill('1 cup kanin')
  await page.getByRole('button', { name: 'Read my meal' }).click()
  await expect(page.getByRole('heading', { name: 'Check your meal' })).toBeVisible()
  const yes = page.getByRole('button', { name: 'Yes, this is right' })
  if (await yes.count()) await yes.first().click()
  await page.getByRole('button', { name: 'Save meal' }).click()
  await expect(page.getByText('1 meal today')).toBeVisible()
  await workout(page)
})

test('settings: change goal, change password, delete account', async ({ page }) => {
  const NEXT = 'another long password'
  const email = await begin(page, 'gain')
  await page.getByRole('button', { name: 'Go to Today' }).click()

  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('link', { name: /Goal and body/ }).click()
  await answer(page, /goal/, 'Lose weight')
  await page.getByLabel('Goal weight').fill('55')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText(/Your daily target: [\d,]+ to [\d,]+ kcal a day/)).toBeVisible()
  await page.goto('/')
  await expect(page.getByText('Losing: 58.0 kg now, 55 kg goal')).toBeVisible()

  await page.goto('/settings/password')
  await page.getByLabel('Password now', { exact: true }).fill(PASSWORD)
  await page.getByLabel('New password', { exact: true }).fill(NEXT)
  await page.getByRole('button', { name: 'Change password' }).click()
  expect(await saveCode(page)).not.toBe('')
  await expect(page).toHaveURL(/\/settings$/)

  await page.goto('/settings/data')
  await page.getByRole('button', { name: 'Log out' }).click()
  await page.getByRole('button', { name: 'I have an account' }).click()
  const logIn = async (password: string) => {
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Log in' }).click()
  }
  await logIn(PASSWORD)
  await expect(page.getByRole('alert')).toBeVisible()
  await logIn(NEXT)
  await expect(page.getByRole('heading', { name: 'Wednesday 23 December' })).toBeVisible()

  await page.goto('/settings/data')
  await page.getByRole('button', { name: 'Delete my account' }).click()
  await page.getByLabel('Your password', { exact: true }).fill(NEXT)
  await page.getByRole('button', { name: 'Delete for good' }).click()
  await expect(page.getByText('Your account and all its data are deleted.')).toBeVisible()
  await logIn(NEXT)
  await expect(page.getByRole('alert')).toBeVisible()
})

test('somebody with older terms agrees before the camera check, and is not asked again', async ({ page }) => {
  const email = await begin(page, 'gain')
  await saveChecks(page)
  backend('oldterms', email)
  await visit(page, '/check-exercise')
  const question = page.getByRole('heading', { name: 'The terms have changed' })
  await expect(question).toBeVisible()
  await expect(page.getByLabel('Plank', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Not now' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByText('12 squats')).toBeVisible() // what was saved before is still there

  await visit(page, '/check-exercise')
  await page.getByRole('button', { name: 'Agree' }).click()
  await expect(page.getByText('Please tick this box, or choose Not now.')).toBeVisible()
  await page.getByLabel('I agree to the terms and the privacy notice').check({ force: true })
  await page.getByRole('button', { name: 'Agree' }).click()
  await expect(page.getByLabel('Plank', { exact: true })).toBeAttached()
  await expect(question).toHaveCount(0)
  await visit(page, '/check-exercise')
  await expect(page.getByLabel('Plank', { exact: true })).toBeAttached()
})
