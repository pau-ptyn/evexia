import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium, expect, test, type Page } from '@playwright/test'
import { build, preview, type PreviewServer } from 'vite'
import type { startPose } from '../src/pose/camera.ts'
import type { Point } from '../src/pose/types.ts'

// A film of a real person (see media/README.md) takes the place of the camera. The real camera is never opened.
const CLIP = fileURLToPath(new URL('./media/squat.mjpeg', import.meta.url))
// The film shows a real person, so it is not in the repo. Without it these tests are skipped.
test.skip(!existsSync(CLIP), 'e2e/media/squat.mjpeg is not here, see media/README.md')
const ARGS = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${CLIP}`]
const ROOT = fileURLToPath(new URL('..', import.meta.url))
const PAGE = 'node_modules/.pose-page/index.html'
const OUT = 'node_modules/.pose-e2e'
const PORT = 5190
const URL_ = `http://localhost:${PORT}/${PAGE}`

type Frame = { points: Point[] | null; timeMs: number; aspect: number }
type Harness = { startPose: typeof startPose; frames: Frame[]; delegate: string; stream: MediaStream; stop(): void; begin(signal?: AbortSignal): Promise<string> }
declare global {
  interface Window { pose: Harness }
}

let server: PreviewServer

test.use({ launchOptions: { args: ARGS } })

test.beforeAll(async () => {
  test.setTimeout(120_000)
  mkdirSync(new URL('../node_modules/.pose-page', import.meta.url), { recursive: true })
  writeFileSync(
    new URL(`../${PAGE}`, import.meta.url),
    `<!doctype html><video id="v" width="320" height="240"></video><script type="module">
      import { startPose } from '/src/pose/camera.ts'
      const video = document.getElementById('v')
      const pose = (window.pose = { startPose, frames: [], delegate: '' })
      const Real = Worker
      window.Worker = class extends Real {
        constructor(...all) {
          super(...all)
          this.addEventListener('message', ({ data }) => data.type === 'ready' && (pose.delegate = data.delegate))
        }
      }
      const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia = async (want) => (pose.stream = await open(want))
      pose.begin = (signal) =>
        startPose(video, (points, timeMs, aspect) => pose.frames.push({ points, timeMs, aspect }), 'user', { signal }).then(
          ({ stop }) => ((pose.stop = stop), 'started'),
          (error) => error.code + ' ' + error.name,
        )
    </script>`,
  )
  await build({ root: ROOT, logLevel: 'error', build: { outDir: OUT, emptyOutDir: true, rolldownOptions: { input: PAGE } } })
  server = await preview({ root: ROOT, logLevel: 'error', build: { outDir: OUT }, preview: { port: PORT, strictPort: true } })
})
test.afterAll(async () => {
  await server?.close()
  for (const dir of ['.pose-page', '.pose-e2e']) rmSync(new URL(`../node_modules/${dir}`, import.meta.url), { recursive: true, force: true })
})

const angle = (a: Point, b: Point, c: Point, aspect: number) => {
  const to = (p: Point) => Math.atan2(p.y - b.y, (p.x - b.x) * aspect)
  const d = Math.abs(to(a) - to(c)) * (180 / Math.PI)
  return d > 180 ? 360 - d : d
}
const cameraOff = (page: Page) => page.evaluate(() => window.pose.stream.getTracks().every((t) => t.readyState === 'ended') && document.querySelector('video')!.srcObject === null)

async function track(page: Page, count: number) {
  await page.goto(URL_)
  const start = Date.now()
  expect(await page.evaluate(() => window.pose.begin())).toBe('started')
  const loadMs = Date.now() - start
  await page.waitForFunction((n) => window.pose.frames.length >= n, count, { timeout: 40_000 })
  const { frames, delegate } = await page.evaluate(() => ({ frames: window.pose.frames, delegate: window.pose.delegate }))
  const seen = frames.filter((f) => f.points)
  const fps = ((frames.length - 1) * 1000) / (frames.at(-1)!.timeMs - frames[0].timeMs)
  console.log(`${delegate}: ready in ${loadMs} ms, ${fps.toFixed(1)} frames a second, person in ${seen.length} of ${frames.length} frames`)
  return { frames, seen, delegate }
}

test('finds the 33 body points of a real person doing a squat, with our own files only', async ({ page }) => {
  const asked: string[] = []
  page.context().on('request', (request) => asked.push(request.url()))
  const { frames, seen } = await track(page, 90)
  expect(seen.length).toBeGreaterThan(frames.length * 0.8)
  for (const { points, aspect } of seen) {
    expect(points).toHaveLength(33)
    expect(points!.every((p) => [p.x, p.y, p.z, p.visibility].every(Number.isFinite))).toBe(true)
    expect(aspect).toBeCloseTo(640 / 480)
  }
  expect(frames.every((f, i) => i === 0 || f.timeMs > frames[i - 1].timeMs)).toBe(true)

  // Hip, knee and ankle on the side that the camera sees best: straight when standing, bent in the squat.
  const knees = seen.map(({ points: p, aspect }) => (p![25].visibility > p![26].visibility ? angle(p![23], p![25], p![27], aspect) : angle(p![24], p![26], p![28], aspect)))
  console.log(`knee angle from ${Math.min(...knees).toFixed(0)} to ${Math.max(...knees).toFixed(0)} degrees`)
  expect(Math.max(...knees)).toBeGreaterThan(155)
  expect(Math.min(...knees)).toBeLessThan(100)

  expect(asked.some((url) => url.endsWith('.wasm'))).toBe(true) // requests of the worker are seen too
  expect(asked.filter((url) => !url.startsWith(`http://localhost:${PORT}/`))).toEqual([])

  const count = await page.evaluate(() => (window.pose.stop(), window.pose.frames.length))
  expect(await cameraOff(page)).toBe(true)
  await page.waitForTimeout(300)
  expect(await page.evaluate(() => window.pose.frames.length)).toBe(count)
})

test('uses the CPU when the GPU is only software', async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: [...ARGS, '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  try {
    const { seen, delegate } = await track(await browser.newPage(), 10)
    expect(delegate).toBe('CPU')
    expect(seen.at(-1)!.points).toHaveLength(33)
  } finally {
    await browser.close()
  }
})

test('a missing model and a cancel both turn the camera off', async ({ page }) => {
  await page.context().route('**/*.task', (route) => route.fulfill({ status: 500 }))
  await page.goto(URL_)
  expect(await page.evaluate(() => window.pose.begin())).toBe('load PoseError')
  expect(await cameraOff(page)).toBe(true)

  await page.context().unroute('**/*.task')
  await page.reload()
  const result = await page.evaluate(async () => {
    const cancel = new AbortController()
    const starting = window.pose.begin(cancel.signal)
    while (!window.pose.stream) await new Promise((done) => setTimeout(done, 5))
    cancel.abort()
    return starting
  })
  expect(result).toContain('AbortError')
  expect(await cameraOff(page)).toBe(true)
})
