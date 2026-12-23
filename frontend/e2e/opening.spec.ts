import { expect, test } from '@playwright/test'

type Log = { seen?: number; whole?: number; gone?: number; bare?: boolean }

/** Watches every frame from the start of the page. */
const watch = () => {
  const log: Log = {}
  Object.assign(window, { log })
  const look = () => {
    const now = performance.now()
    const cover = document.querySelector('.opening')
    const needle = cover?.querySelector('svg > g:last-of-type')
    if (cover) log.seen ??= now
    if (cover && needle?.getAttribute('opacity') === '0') log.whole ??= now
    if (!cover && log.seen && !log.gone) {
      log.gone = now
      log.bare = !document.querySelector('h1')
    }
    requestAnimationFrame(look)
  }
  look()
}

for (const slower of [1, 4])
  test(`the opening jumper is finished and seen whole, with the processor ${slower} times slower`, async ({ page }) => {
    await page.addInitScript(watch)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: slower })
    await page.goto('/')
    await expect(page.locator('.opening')).toHaveCSS('position', 'fixed')
    await page.waitForFunction(() => (window as unknown as { log: Log }).log.gone)
    const log = await page.evaluate(() => (window as unknown as { log: Required<Log> }).log)
    expect(log.gone - log.seen).toBeGreaterThanOrEqual(1980) // to the nearest frame
    expect(log.gone - log.whole).toBeGreaterThanOrEqual(280)
    expect(log.bare).toBe(false)
    await page.getByRole('link', { name: 'I have an account' }).or(page.getByRole('button', { name: 'I have an account' })).click()
    await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible()
    await expect(page.locator('.art-loading')).toHaveCount(0)
  })
