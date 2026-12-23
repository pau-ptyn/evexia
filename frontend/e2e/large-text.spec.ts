import { expect, test, type Page } from '@playwright/test'
import { backend, begin, getStarted, goalStep, healthy, step } from './helpers.ts'

/** Text at 200 percent on a small phone: the page must not scroll sideways, and words must not be cut or lie on each other. */
async function problems(page: Page) {
  await page.addStyleTag({ content: 'html { font-size: 200% !important }' })
  await page.waitForTimeout(300)
  return page.evaluate(() => {
    const found: string[] = []
    const over = document.documentElement.scrollWidth - document.documentElement.clientWidth
    if (over > 0) found.push(`page is ${over} px too wide`)
    const visible = (el: Element) => el.checkVisibility() && !el.closest('.visually-hidden, .art-day-comma, [aria-hidden="true"]')
    for (const el of document.querySelectorAll('h1, h2, h3, p, b, dt, dd, label, legend, button, a, .art-choice-text > span, .art-day-name, .art-navtile')) {
      if (!visible(el)) continue
      const box = document.createRange()
      box.selectNodeContents(el)
      const r = box.getBoundingClientRect()
      if (r.width && (r.right > innerWidth + 1 || r.left < -1)) found.push(`cut: ${el.textContent!.slice(0, 40)}`)
    }
    const days = [...document.querySelectorAll('.art-days li')].map((li) => {
      const box = document.createRange()
      box.selectNodeContents(li.querySelector('.art-day-name')!)
      return box.getBoundingClientRect()
    })
    days.forEach((r, i) => {
      const next = days[i + 1]
      if (next && r.right > next.left && Math.abs(r.top - next.top) < 5) found.push(`day ${i} lies on the next one`)
    })
    return found
  })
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
