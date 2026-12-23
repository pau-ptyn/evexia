import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import { begin, visit } from './helpers.ts'

// A film of a real squat (see media/README.md) takes the place of the camera. The real camera is never opened.
const CLIP = fileURLToPath(new URL('./media/squat.mjpeg', import.meta.url))
// The film shows a real person, so it is not in the repo. Without it these tests are skipped.
test.skip(!existsSync(CLIP), 'e2e/media/squat.mjpeg is not here, see media/README.md')
test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${CLIP}`] } })

test('counts squats from the camera film, saves them, and removes them again', async ({ page }) => {
  test.setTimeout(150_000)
  await begin(page, 'gain')
  await visit(page, '/')
  await page.getByRole('link', { name: 'Check an exercise with the camera' }).click()
  await page.getByLabel('Squats', { exact: true }).check({ force: true })
  await page.waitForTimeout(500) // the button does nothing in its first moment, against double taps
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByRole('button', { name: 'Finish' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('number')).toHaveText(/^[1-9]/, { timeout: 60_000 })
  await page.getByRole('button', { name: 'Finish' }).click()
  const title = page.getByRole('heading', { level: 1, name: /^\d+ squats?$/ })
  await expect(title).toBeVisible()
  const reps = await title.innerText()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText(`${reps} saved`)).toBeVisible()
  const row = page.getByRole('region', { name: 'Exercise check' }).getByRole('listitem')
  await expect(row).toContainText(reps)
  await expect(page.getByRole('button', { name: 'Mark as done' })).toBeVisible() // a check does not finish the workout

  await row.getByRole('button', { name: /^Remove/ }).click()
  await row.getByRole('button', { name: 'Remove check' }).click()
  await expect(row).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('link', { name: 'Check an exercise with the camera' })).toBeVisible()
  await expect(row).toHaveCount(0)
})

test('the plank timer does not run while the person is not in a plank', async ({ page }) => {
  test.setTimeout(150_000)
  await begin(page, 'gain')
  await visit(page, '/check-exercise')
  await page.getByLabel('Plank', { exact: true }).check({ force: true })
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByRole('button', { name: 'Finish' })).toBeVisible({ timeout: 60_000 })
  await page.waitForTimeout(6000) // the film shows somebody doing squats
  await expect(page.getByTestId('number')).toHaveText('0:00')
  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'No time counted' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0)
})
