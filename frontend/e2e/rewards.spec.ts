import { expect, test, type Page } from '@playwright/test'
import { askByApi, backend, begin, ownerPage, qrPicture, visit } from './helpers.ts'

const open = (page: Page) => page.evaluate(async () => (await (await fetch('/api/rewards')).json()) as { points: { earned: number; spent: number; available: number }; requests: { status: string }[] })

/** A new person with 1,050 points, on Today. */
async function withPoints(page: Page) {
  const email = await begin(page, 'gain')
  backend('points', email)
  await visit(page, '/')
  return email
}

async function ask(page: Page, pesos: number) {
  await page.getByRole('radio', { name: new RegExp(`₱${pesos}\\b`) }).check({ force: true })
  await page.getByTestId('qr').setInputFiles(await qrPicture(page))
  await expect(page.getByRole('img', { name: /QR/ })).toBeVisible()
  await page.getByRole('button', { name: `Ask for ₱${pesos}`, exact: true }).click()
  await expect(page.getByText('Waiting', { exact: true })).toBeVisible()
}

test('a person asks for ₱100, the owner sees the proof and the QR code and pays, and the points are spent', async ({ page, browser }) => {
  const email = await withPoints(page)
  await page.getByRole('link', { name: 'Points and rewards' }).click()
  await expect(page).toHaveURL(/\/rewards$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Points and rewards' })).toBeVisible()
  await expect(page.getByText(/1,050/).first()).toBeVisible()
  await ask(page, 100)

  // One request at a time: not on the screen, not after a reload, and not by the API.
  await expect(page.getByRole('button', { name: /^Ask for/ })).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('Waiting', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Ask for/ })).toHaveCount(0)
  expect(await askByApi(page, 50)).toMatchObject({ status: 409, code: 'request_open' })

  const { page: owner } = await ownerPage(browser)
  const card = owner.getByRole('listitem').filter({ hasText: email })
  await expect(card).toContainText('₱100')
  await expect(card).toContainText('8,400')
  await card.getByRole('button', { name: 'Show the QR code' }).click()
  const qr = card.getByRole('img', { name: /QR/ })
  await expect(qr).toBeVisible()
  await expect.poll(() => qr.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(600)
  await card.getByRole('button', { name: 'I paid it' }).click()
  await card.getByRole('button', { name: 'Yes, I sent ₱100' }).click()
  await expect(owner.getByText('Marked as paid')).toBeVisible()
  await expect(qr).toHaveCount(0)
  await expect(card).toContainText('₱100, paid')

  await page.reload()
  await expect(page.getByText('Paid', { exact: true })).toBeVisible()
  expect((await open(page)).points).toMatchObject({ earned: 1050, spent: 1000, available: 50 })
  await owner.context().close()
})

test('the owner refuses with a reason, and the person reads it and has the points back', async ({ page, browser }) => {
  const email = await withPoints(page)
  await visit(page, '/rewards')
  await ask(page, 50)
  expect((await open(page)).points.available).toBe(550)

  const { page: owner } = await ownerPage(browser)
  const card = owner.getByRole('listitem').filter({ hasText: email })
  await card.getByRole('button', { name: 'Refuse' }).click()
  const reason = 'The QR code cannot be read. Please send a new one.'
  await card.getByRole('textbox').fill(reason)
  await card.getByRole('button', { name: 'Refuse ₱50' }).click()
  await expect(card).toContainText('₱50, refused')

  await page.reload()
  await expect(page.getByText('Refused', { exact: true })).toBeVisible()
  await expect(page.getByText(reason)).toBeVisible()
  expect((await open(page)).points.available).toBe(1050)
  await owner.context().close()
})

test('a person removes a request, and nobody else can see the owner pages', async ({ page }) => {
  await withPoints(page)
  await visit(page, '/rewards')
  await ask(page, 100)
  const owner = await page.evaluate(async () => {
    const answer = await fetch('/api/rewards/owner')
    return [answer.status, (await answer.json()).error.code]
  })
  expect(owner).toEqual([404, 'not_found'])
  await page.getByRole('button', { name: 'Remove your request for ₱100' }).click()
  await page.getByRole('button', { name: 'Remove request' }).click()
  await expect(page.getByText('Request removed. You can use its points again.')).toBeVisible()
  await expect(page.getByText('Waiting', { exact: true })).toHaveCount(0)
  const after = await open(page)
  expect(after.requests.map((r) => r.status)).toEqual(['cancelled'])
  expect(after.points.available).toBe(1050)
  await visit(page, '/settings')
  await expect(page.getByRole('link', { name: /Reward requests/ })).toHaveCount(0)
})
