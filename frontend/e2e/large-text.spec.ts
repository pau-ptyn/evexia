import { expect, test, type Page } from '@playwright/test'
import { blocked, cutOff } from './fits.ts'
import { askByApi, backend, begin, choosePlank, getStarted, goalStep, healthy, ownerPage, qrPicture, saveChecks, step, visit } from './helpers.ts'

/** Text at 200 percent on a small phone: the page must not scroll sideways, and words must not be cut or lie on each other. */
async function problems(page: Page) {
  await page.addStyleTag({ content: 'html { font-size: 200% !important }' })
  await page.waitForTimeout(300)
  return cutOff(page)
}

test('text at 200 percent fits on a phone of 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  const all: Record<string, string[]> = {}
  const look = async (name: string) => {
    const found = await problems(page)
    if (found.length) all[name] = found
    await page.screenshot({ path: `test-results/large/${name}.png`, fullPage: true })
  }
  await getStarted(page)
  await step(page, 'Your goal')
  await look('goal')
  await goalStep(page, 'gain')
  await step(page, 'Your health')
  await look('health')
  await healthy(page)
  await step(page, 'Your body and goal')
  await look('body')
  await page.context().clearCookies()
  await page.evaluate(() => sessionStorage.clear())
  const email = await begin(page, 'gain')
  await look('ready')
  backend('history', email)
  for (const path of ['/', '/calendar', '/progress', '/settings', '/settings/goal', '/settings/data', '/photo', '/type', '/about']) {
    await page.goto(path)
    await page.locator('h1').first().waitFor()
    await page.waitForLoadState('networkidle')
    await look(path.slice(1).replace('/', '-') || 'today')
  }
  expect(all).toEqual({})
})

test('the exercise check, step settings and saved checks fit with text at 200 percent', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  const all: Record<string, string[]> = {}
  const look = async (name: string) => {
    const found = [...(await problems(page)), ...(await blocked(page))]
    if (found.length) all[name] = found
    await page.screenshot({ path: `test-results/large/${name}.png`, fullPage: true })
  }
  await begin(page, 'gain')
  await saveChecks(page)
  await visit(page, '/check-exercise')
  await look('check-exercise')
  await choosePlank(page)
  await look('check-exercise-plank')
  await visit(page, '/settings/steps')
  await look('settings-steps')
  await visit(page, '/')
  await expect(page.getByText('12 squats')).toBeVisible()
  await look('today-checks')
  await page.getByRole('button', { name: /^Remove Plank for 1 min 15 s/ }).click()
  await look('today-checks-remove')
  expect(all).toEqual({})
})

test('rewards and the reward requests of the owner fit with text at 200 percent', async ({ page, browser }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  const all: Record<string, string[]> = {}
  const look = async (on: Page, name: string) => {
    const found = [...(await problems(on)), ...(await blocked(on))]
    if (found.length) all[name] = found
    await on.screenshot({ path: `test-results/large/${name}.png`, fullPage: true })
  }
  const email = await begin(page, 'gain')
  backend('points', email)
  await visit(page, '/')
  await look(page, 'today-points')
  await visit(page, '/rewards')
  await look(page, 'rewards')
  await page.getByTestId('qr').setInputFiles(await qrPicture(page))
  await expect(page.getByRole('img', { name: /QR/ })).toBeVisible()
  await look(page, 'rewards-chosen')
  expect((await askByApi(page, 100)).status).toBe(201)
  await visit(page, '/rewards')
  await expect(page.getByText('Waiting', { exact: true })).toBeVisible()
  await look(page, 'rewards-waiting')

  const { page: owner } = await ownerPage(browser)
  await owner.setViewportSize({ width: 360, height: 640 })
  const card = owner.getByRole('listitem').filter({ hasText: email })
  await card.getByRole('button', { name: 'Show the QR code' }).click()
  await expect(card.getByRole('img', { name: /QR/ })).toBeVisible()
  await card.getByRole('button', { name: 'Refuse' }).click()
  await look(owner, 'requests-open')
  await owner.context().close()
  expect(all).toEqual({})
})
