import { expect, test, type Locator, type Page } from '@playwright/test'
import { setUp, signUp } from './helpers.ts'

const PHONES = [[390, 844], [412, 780], [360, 640]] as const

/** On screen without scrolling, with nothing painted over its corners. */
async function inView(target: Locator) {
  await expect(target).toBeVisible()
  const problem = await target.evaluate((el) => {
    const r = el.getBoundingClientRect()
    if (r.top < 0 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) return `outside: ${r.top} to ${r.bottom} of ${innerHeight}`
    for (const [x, y] of [[r.left + 4, r.top + 4], [r.right - 4, r.top + 4], [r.left + 4, r.bottom - 4], [r.right - 4, r.bottom - 4]]) {
      const top = document.elementFromPoint(x, y)
      if (!top || !el.contains(top)) return `covered at ${x}, ${y} by ${top?.className}`
    }
    return null
  })
  expect(problem, String(target)).toBeNull()
}

async function cameraInView(page: Page, ...more: Locator[]) {
  for (const [width, height] of PHONES) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => scrollTo(0, 0))
    for (const target of [page.getByRole('button', { name: 'Take a food photo' }), page.getByRole('link', { name: 'Type it instead' }), ...more]) await inView(target)
  }
}

for (const goal of ['gain', 'lose'] as const) {
  test(`${goal}: the camera button is in the first view on every kind of day`, async ({ page }) => {
    await signUp(page)
    await setUp(page, goal)
    await page.getByRole('button', { name: 'Go to today' }).click()
    const fold = page.getByRole('button', { name: /^\d exercises$/ })
    const done = page.getByRole('button', { name: 'Mark as done' })
    await cameraInView(page, page.getByRole('heading', { name: /, \d+ min$/ }), fold, done)

    await done.click()
    await expect(page.getByText('Done for today')).toBeVisible()
    await cameraInView(page, page.getByRole('button', { name: 'Undo' }))
    await page.getByRole('button', { name: 'Undo' }).click()

    await fold.click()
    await cameraInView(page)
    await page.getByRole('button', { name: 'Move to another day' }).click()
    await page.getByRole('button', { name: 'Sun 27' }).click()
    await expect(page.getByRole('heading', { name: 'Rest day' })).toBeVisible()
    await cameraInView(page)
  })
}

test('check your meal: two and a half foods in view, with the total and Save meal', async ({ page }) => {
  await signUp(page)
  await setUp(page, 'gain')
  await page.goto('/photo')
  await page.getByRole('button', { name: 'Yes, I agree' }).click()
  await page.getByTestId('album').setInputFiles('../docs/design/option-b-frieze.png')
  await page.getByRole('button', { name: 'Read this photo' }).click()
  await expect(page.getByText('Not sure, please check')).toHaveCount(3)
  await page.evaluate(() => scrollTo(0, 0))
  const save = page.getByRole('button', { name: 'Save meal' })
  await inView(save)
  await inView(page.locator('.total-kcal'))
  const third = (await page.locator('.item').nth(2).boundingBox())!
  const bar = (await page.locator('.check-sea').boundingBox())!
  expect(third.y + third.height / 2).toBeLessThanOrEqual(bar.y)
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  await inView(save)
  await inView(page.getByRole('button', { name: 'Remove Fried egg' }))
})

test('settings pages on phones have no bar over their buttons', async ({ page }) => {
  await signUp(page)
  await setUp(page, 'gain')
  await page.goto('/settings')
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  await page.goto('/settings/goal')
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden()
})
