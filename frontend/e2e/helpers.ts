import { execFileSync } from 'node:child_process'
import { expect, type Page } from '@playwright/test'

/** The same moment as START in backend.py: Wednesday 23 December 2026, 10:00 in Manila. */
export const NOW = new Date('2026-12-23T02:00:00Z')
export const PASSWORD = 'long enough words'

const PYTHON = process.platform === 'win32' ? '../backend/.venv/Scripts/python.exe' : '../backend/.venv/bin/python'
export const backend = (...args: string[]) => execFileSync(PYTHON, ['e2e/backend.py', ...args], { encoding: 'utf8' }).trim().split('\n').pop()!

export const answer = (page: Page, question: string | RegExp, choice: string) => page.getByRole('group', { name: question }).getByLabel(choice, { exact: true }).check({ force: true })

export async function signUp(page: Page, onCode?: () => Promise<void>) {
  await page.clock.install({ time: NOW })
  const email = `e2e-${Date.now()}-${Math.floor(performance.now())}@example.com`
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign up' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByLabel('Invite code').fill(backend('invite'))
  await page.getByLabel('I am 18 or older').check({ force: true })
  await page.getByRole('button', { name: 'Sign up' }).click()
  await onCode?.()
  await saveCode(page)
  return email
}

/** Reads the recovery code and confirms that it is saved. */
export async function saveCode(page: Page) {
  await expect(page.getByRole('heading', { name: 'Save your recovery code' })).toBeVisible()
  const code = await page.getByTestId('recovery-code').innerText()
  await page.getByLabel('I saved my recovery code').check({ force: true })
  await page.getByRole('button', { name: 'Continue' }).click()
  return code
}

export async function healthy(page: Page, yes?: RegExp) {
  for (const q of [/pregnant/, /eating disorder/, /kidney/, /Does any/]) await answer(page, q, String(q) === String(yes) ? 'Yes' : 'No')
  await page.getByRole('button', { name: 'Next' }).click()
}

export async function setUp(page: Page, goal: 'gain' | 'lose') {
  await healthy(page)
  await answer(page, 'What is your goal?', goal === 'gain' ? 'Gain weight' : 'Lose weight')
  await page.getByLabel('Weight now').fill(goal === 'gain' ? '58' : '82')
  await page.getByLabel('Goal weight').fill(goal === 'gain' ? '64' : '74')
  await page.getByLabel('Height').fill('170')
  await page.getByLabel('Date of birth').fill('1998-01-01')
  await answer(page, 'Sex', goal === 'gain' ? 'Male' : 'Female')
  await answer(page, /How active/, 'Light')
  await page.getByRole('button', { name: 'Next' }).click()
  await answer(page, /Where do you/, 'At home, no equipment')
  await page.getByLabel('Days a week').selectOption('6')
  await answer(page, /How used/, 'Beginner')
  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(page.getByRole('heading', { name: 'Your daily target' })).toBeVisible()
}
