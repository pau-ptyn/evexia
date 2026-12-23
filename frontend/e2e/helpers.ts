import { execFileSync } from 'node:child_process'
import { expect, type Page } from '@playwright/test'

/** The same moment as START in backend.py: Wednesday 23 December 2026, 10:00 in Manila. */
export const NOW = new Date('2026-12-23T02:00:00Z')
export const PASSWORD = 'long enough words'

const PYTHON = process.platform === 'win32' ? '../backend/.venv/Scripts/python.exe' : '../backend/.venv/bin/python'
export const backend = (...args: string[]) => execFileSync(PYTHON, ['e2e/backend.py', ...args], { encoding: 'utf8' }).trim().split('\n').pop()!

export const answer = (page: Page, question: string | RegExp, choice: string) => page.getByRole('group', { name: question }).getByLabel(choice, { exact: true }).check({ force: true })

export const next = (page: Page, name = 'Next') => page.getByRole('button', { name, exact: true }).click()
export const step = (page: Page, name: string) => expect(page.getByRole('heading', { level: 1, name })).toBeVisible()

export async function getStarted(page: Page) {
  await page.clock.install({ time: NOW })
  await page.goto('/')
  await next(page, 'Get started')
}

export async function agree(page: Page) {
  await step(page, 'Terms and privacy')
  await page.getByLabel('I am 18 or older').check({ force: true })
  await page.getByLabel('I agree to the terms and the privacy notice').check({ force: true })
  await next(page, 'Continue')
}

export async function account(page: Page, invite = backend('invite')) {
  await step(page, 'Make your account')
  const email = `e2e-${Date.now()}-${Math.floor(performance.now())}@example.com`
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByLabel('Invite code').fill(invite)
  await next(page, 'Make my account')
  return email
}

/** The whole start, from the first page to the finished plan. */
export async function begin(page: Page, goal: 'gain' | 'lose') {
  await getStarted(page)
  await choose(page, goal)
  await agree(page)
  const email = await account(page)
  await saveCode(page)
  await step(page, 'Your plan')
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
  await step(page, 'Your health')
  for (const q of [/pregnant/, /eating disorder/, /kidney/, /Does any/]) await answer(page, q, String(q) === String(yes) ? 'Yes' : 'No')
  await next(page)
}

export async function goalStep(page: Page, goal: 'gain' | 'lose') {
  await step(page, 'Your goal')
  await answer(page, 'What is your goal?', goal === 'gain' ? 'Gain weight' : 'Lose weight')
  await next(page)
}

export async function bodyStep(page: Page, goal: 'gain' | 'lose') {
  await step(page, 'Your body and goal')
  await page.getByLabel('Weight now').fill(goal === 'gain' ? '58' : '82')
  await page.getByLabel('Goal weight').fill(goal === 'gain' ? '64' : '74')
  await page.getByLabel('Height').fill('170')
  await page.getByLabel('Date of birth').fill('1998-01-01')
  await answer(page, 'Sex', goal === 'gain' ? 'Male' : 'Female')
  await answer(page, /How active/, 'Light')
  await next(page)
}

export async function exerciseStep(page: Page, place = 'At home, no equipment', button = 'Next') {
  await step(page, 'Your exercise')
  await answer(page, /Where do you/, place)
  await page.getByLabel('Days a week').selectOption('6')
  await answer(page, /How used/, 'Beginner')
  await next(page, button)
}

export async function choose(page: Page, goal: 'gain' | 'lose') {
  await goalStep(page, goal)
  await healthy(page)
  await bodyStep(page, goal)
  await exerciseStep(page)
}

/** A plank and squats of today, saved by the real API for the person who is logged in on this page. */
export async function saveChecks(page: Page) {
  const codes = await page.evaluate(async () => {
    const codes: number[] = []
    for (const check of [{ exercise: 'plank', reps: null, seconds: 75 }, { exercise: 'squat', reps: 12, seconds: 48 }]) {
      const body = JSON.stringify({ client_id: crypto.randomUUID(), ...check })
      codes.push((await fetch('/api/activity/checks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })).status)
    }
    return codes
  })
  expect(codes).toEqual([201, 201])
}

/** Opens a page and waits until its data and drawings are there. */
export async function visit(page: Page, path: string) {
  await page.goto(path)
  await page.locator('h1').first().waitFor()
  await page.locator('.opening').waitFor({ state: 'detached' })
  await page.waitForLoadState('networkidle')
}

/** The exercise check with Plank chosen. The camera stays closed: that needs the Start button. */
export async function choosePlank(page: Page) {
  await visit(page, '/check-exercise')
  await page.getByLabel('Plank', { exact: true }).check({ force: true })
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible()
}
