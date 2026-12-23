import { expect, test } from '@playwright/test'
import { begin } from './helpers.ts'

for (const goal of ['gain', 'lose'] as const)
  test(`the camera button is fully visible without scrolling, and calendar days are big enough (${goal})`, async ({ page }) => {
    await begin(page, goal)
    for (const [width, height] of [[390, 844], [412, 780], [360, 640]]) {
      await page.setViewportSize({ width, height })
      await page.goto('/')
      const camera = page.getByRole('button', { name: 'Take a food photo' })
      await expect(page.locator('.opening')).toHaveCount(0)
      const box = (await camera.boundingBox())!
      const nav = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!
      expect(await page.evaluate(() => scrollY)).toBe(0)
      expect(box.y).toBeGreaterThanOrEqual(0)
      expect(box.y + box.height, `${width} x ${height}`).toBeLessThanOrEqual(nav.y)
    }
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto('/calendar')
    const day = page.getByRole('button', { name: /^Wednesday 23 December/ }).last()
    const box = (await day.boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(43.9)
    expect(box.height).toBeGreaterThanOrEqual(44)
  })
