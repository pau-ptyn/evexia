import { expect, test, type Locator, type Page } from '@playwright/test'
import { blocked, cutOff } from './fits.ts'
import { askByApi, backend, begin, choosePlank, ownerPage, qrPicture, saveChecks, visit } from './helpers.ts'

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
    await begin(page, goal)
    await page.getByRole('button', { name: 'Go to Today' }).click()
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
  await begin(page, 'gain')
  await page.goto('/photo')
  await page.getByRole('button', { name: 'Yes, I agree' }).click()
  await page.getByTestId('album').setInputFiles('../docs/design/greek/greek-5-embroidery.png')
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
  await begin(page, 'gain')
  await page.goto('/settings')
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  await page.goto('/settings/goal')
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden()
})

test('the exercise check, step settings and saved checks fit on phones and a wide screen', async ({ page }) => {
  await begin(page, 'gain')
  await saveChecks(page)
  const all: Record<string, string[]> = {}
  const look = async (name: string) => {
    for (const [width, height] of [...PHONES, [1280, 800]] as const) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(300)
      const found = [...(await cutOff(page)), ...(await blocked(page))]
      if (found.length) all[`${name} ${width}`] = found
      await page.screenshot({ path: `test-results/activity/${name}-${width}.png`, fullPage: true })
    }
  }
  await visit(page, '/check-exercise')
  await expect(page.getByRole('button', { name: 'Start' })).toHaveCount(0)
  await look('check-exercise')
  await page.setViewportSize({ width: 360, height: 640 })
  await page.getByLabel('Plank', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Get ready' })).toBeInViewport({ ratio: 1 })
  // The page slides down to it, so wait for the end of the slide.
  await expect(page.getByRole('button', { name: 'Start' })).toBeInViewport({ ratio: 1 })
  await inView(page.getByRole('button', { name: 'Start' }))
  await choosePlank(page)
  await expect(page.getByText('The timer runs only while the camera sees you')).toBeVisible()
  await look('check-exercise-plank')
  await visit(page, '/settings/steps')
  await expect(page.getByText('The website cannot count steps.')).toBeVisible()
  await look('settings-steps')
  await visit(page, '/')
  const checks = page.getByRole('region', { name: 'Exercise check' }).getByRole('listitem')
  await expect(checks).toHaveCount(2)
  await expect(checks.nth(0)).toContainText('Plank for 1 min 15 s')
  await expect(checks.nth(1)).toContainText('12 squats in 48 seconds')
  await cameraInView(page)
  await look('today-checks')

  // The same page inside the Android app, with a made-up phone that has a step sensor. Nothing is counted.
  await page.addInitScript(() => {
    const Steps = {
      status: async () => ({ supported: true, allowed: false, on: false }), days: async () => ({ days: [] }), stop: async () => {}, clear: async () => {},
      addListener: () => ({ remove: async () => {} }),
    }
    Object.assign(window, { Capacitor: { isNativePlatform: () => true, Plugins: { Steps, App: { addListener: () => ({ remove: async () => {} }) } } } })
  })
  await visit(page, '/settings/steps')
  await expect(page.getByRole('button', { name: 'Turn on' })).toBeVisible()
  await look('settings-steps-phone')
  expect(all).toEqual({})
})

test('rewards and the reward requests of the owner fit on phones and a wide screen', async ({ page, browser }) => {
  const email = await begin(page, 'gain')
  backend('points', email)
  const all: Record<string, string[]> = {}
  const look = async (on: Page, name: string) => {
    for (const [width, height] of [...PHONES, [1280, 800]] as const) {
      await on.setViewportSize({ width, height })
      await on.waitForTimeout(300)
      const found = [...(await cutOff(on)), ...(await blocked(on))]
      if (found.length) all[`${name} ${width}`] = found
      await on.screenshot({ path: `test-results/rewards/${name}-${width}.png`, fullPage: true })
    }
  }
  await visit(page, '/')
  await cameraInView(page)
  await look(page, 'today')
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
  const card = owner.getByRole('listitem').filter({ hasText: email })
  await look(owner, 'requests')
  await card.getByRole('button', { name: 'Show the QR code' }).click()
  await expect(card.getByRole('img', { name: /QR/ })).toBeVisible()
  await card.getByRole('button', { name: 'Refuse' }).click()
  await look(owner, 'requests-open')
  await owner.context().close()
  expect(all).toEqual({})
})

/** Takes the place of the camera and of the body model: a grey picture, and the body points of `window.fakeBody`. The real camera is never opened. */
function fakeCamera() {
  type At = [part: number, x: number, y: number]
  const body = (...at: At[]) => {
    const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }))
    for (const [part, x, y] of at) points[part] = { x, y, z: 0, visibility: 0.95 }
    return points
  }
  const twice = ([part, x, y]: At): At[] => [[part, x, y], [part + 1, x + 0.01, y]]
  const poses = {
    plank: body([0, 0.17, 0.52], ...([[11, 0.25, 0.55], [13, 0.25, 0.75], [15, 0.35, 0.75], [23, 0.5, 0.62], [25, 0.65, 0.69], [27, 0.8, 0.75], [31, 0.82, 0.77]] as At[]).flatMap(twice)),
    // Stands and looks at the phone, which gives the longest words.
    front: body([0, 0.5, 0.15], [11, 0.35, 0.3], [12, 0.65, 0.3], [13, 0.3, 0.45], [14, 0.7, 0.45], [15, 0.3, 0.6], [16, 0.7, 0.6], [23, 0.42, 0.6], [24, 0.58, 0.6], [25, 0.42, 0.75], [26, 0.58, 0.75], [27, 0.42, 0.9], [28, 0.58, 0.9]),
  }
  const page = Object.assign(window, { fakeBody: 'front' as keyof typeof poses })
  const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 480 })
  const pen = canvas.getContext('2d')!
  setInterval(() => {
    pen.fillStyle = '#8b8f7a'
    pen.fillRect(0, 0, 640, 480)
  }, 60)
  navigator.mediaDevices.getUserMedia = async () => canvas.captureStream(15)
  class FakeWorker {
    onmessage: (event: { data: unknown }) => void = () => {}
    constructor() {
      setTimeout(() => this.onmessage({ data: { type: 'ready', delegate: 'CPU' } }), 50)
    }
    postMessage({ picture, timeMs }: { picture: ImageBitmap; timeMs: number }) {
      picture.close()
      setTimeout(() => this.onmessage({ data: { type: 'pose', points: poses[page.fakeBody], timeMs } }), 20)
    }
    terminate() {}
  }
  Object.assign(window, { Worker: FakeWorker })
}

test('the live check: the time, the words and Finish are in view, running and paused, also with text at 200 percent', async ({ page }) => {
  await page.addInitScript(fakeCamera)
  await begin(page, 'gain')
  await choosePlank(page)
  await page.waitForTimeout(500) // longer than a double tap
  await page.getByRole('button', { name: 'Start' }).click()
  const finish = page.getByRole('button', { name: 'Finish' })
  await expect(finish).toBeVisible({ timeout: 30_000 })
  const all: Record<string, string[]> = {}
  const look = async (name: string) => {
    for (const large of [false, true]) {
      await page.evaluate((large) => { document.documentElement.style.fontSize = large ? '200%' : '' }, large)
      for (const [width, height] of [...PHONES, [320, 640], [640, 360], [844, 390]] as const) {
        await page.setViewportSize({ width, height })
        await page.evaluate(() => scrollTo(0, 0))
        await page.waitForTimeout(300)
        const at = `${name}-${width}${large ? '-200' : ''}`
        await page.screenshot({ path: `test-results/activity/${at}.png` })
        await inView(finish)
        await inView(page.locator('.reps-words'))
        await expect(page.getByTestId('number')).toBeInViewport({ ratio: 0.95 }) // the frame may trim the empty space above the digits, never the digits
        const found = await cutOff(page)
        if (found.length) all[at] = found
      }
    }
  }
  await page.evaluate(() => Object.assign(window, { fakeBody: 'plank' }))
  await expect(page.getByText('Holding. The time is running.')).toBeVisible()
  await expect(page.getByTestId('number')).not.toHaveText('0:00')
  await look('live-running')
  await page.evaluate(() => Object.assign(window, { fakeBody: 'front' }))
  await expect(page.getByText('Paused. Turn your side to the camera')).toBeVisible()
  await look('live-paused')
  expect(all).toEqual({})
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('heading', { name: /^Plank for/ })).toBeVisible()
})
