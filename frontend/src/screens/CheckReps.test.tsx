import { QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { newQueryClient } from '../api/queries'
import type { HoldState, Point, RepState } from '../pose/types'
import { EXERCISE_SAFETY } from '../lib/terms'
import { ALL, Failure, page, serve, USER } from '../test/server'
import { CheckReps } from './CheckReps'

const ME = { ...USER, terms_ok: true }
type OnFrame = (points: Point[] | null, timeMs: number, aspect: number) => void
const camera = vi.hoisted(() => ({
  start: vi.fn(),
  PoseError: class extends Error {
    code: string
    constructor(code: string) {
      super(code)
      this.code = code
    }
  },
}))
const reps = vi.hoisted(() => ({ create: vi.fn() }))
vi.mock('../pose/camera', () => ({ startPose: camera.start, PoseError: camera.PoseError }))
vi.mock('../pose/reps', () => ({ createCounter: reps.create }))
const holds = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('../pose/hold', () => ({ createHold: () => holds }))
const level = vi.hoisted(() => ({ tilted: false, stop: vi.fn(), watch: vi.fn() }))
vi.mock('../pose/level', () => ({ watchLevel: level.watch }))

type Options = { signal: AbortSignal; onEnd: (error: Error | null) => void }
const stop = vi.fn()
let onEnd: Options['onEnd']
let onFrame: OnFrame
let now: RepState
let hold: HoldState
let hidden = false
let lock: { request: ReturnType<typeof vi.fn>; release: ReturnType<typeof vi.fn> }

beforeEach(() => {
  vi.useFakeTimers()
  stop.mockClear()
  localStorage.clear()
  level.tilted = false
  level.stop.mockClear()
  level.watch.mockReset().mockImplementation(() => ({ tilted: () => level.tilted, stop: level.stop }))
  holds.push.mockReset().mockImplementation(() => hold)
  hidden = false
  now = { reps: 0, phase: 'up', depth: 0, hint: null }
  camera.start.mockReset().mockImplementation(async (_video: HTMLVideoElement, frame: OnFrame, _facing: string, options: Options) => {
    onFrame = frame
    onEnd = options.onEnd
    options.signal.addEventListener('abort', stop)
    return { stop }
  })
  reps.create.mockReset().mockImplementation(() => ({ push: () => now }))
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const release = vi.fn(async () => {})
  lock = { request: vi.fn(async () => ({ release })), release }
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: lock })
})
afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'wakeLock')
  Reflect.deleteProperty(navigator, 'vibrate')
})

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const button = (name: string) => screen.getByRole('button', { name })
const press = async (name: string) => {
  await wait(500) // longer than a double tap
  fireEvent.click(button(name))
  await wait(10)
}
const held = (timeMs: number, state: HoldState) => {
  hold = state
  act(() => onFrame(null, timeMs, 1.6))
}
const frame = (timeMs: number, part: Partial<RepState> = {}) => {
  now = { ...now, ...part }
  act(() => onFrame(null, timeMs, 0.75))
}

function Home() {
  const { state } = useLocation()
  const navigate = useNavigate()
  return <><p>Home {state?.saved}</p><button onClick={() => navigate('/check-exercise')}>Go</button></>
}
async function show(answers = {}, activity = true) {
  const api = serve({ 'GET /auth/me': { user: ME }, 'GET /profile': page({ access: { ...ALL, activity } }), ...answers })
  render(
    <StrictMode>
      <QueryClientProvider client={newQueryClient()}>
        <MemoryRouter initialEntries={['/', '/check-exercise']}>
          <Routes><Route path="/" element={<Home />} /><Route path="/check-exercise" element={<CheckReps />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </StrictMode>,
  )
  await wait(50)
  return api
}
async function live(label = 'Squats', answers = {}) {
  const api = await show(answers)
  fireEvent.click(screen.getByLabelText(label))
  await press('Start')
  return api
}
async function counting(label?: string, answers = {}) {
  const api = await live(label, answers)
  await wait(5000)
  return api
}
async function counted(answers = {}) {
  const api = await counting('Push-ups', answers)
  frame(1000)
  frame(31_000, { reps: 1 })
  frame(66_000, { reps: 12 })
  frame(90_000)
  await press('Finish')
  return api
}

describe('before the camera', () => {
  test('choosing shows the help and that nothing is recorded, and the camera stays off', async () => {
    await show()
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Push-ups'))
    expect(screen.getByText(/about 2 metres/)).toBeInTheDocument()
    expect(screen.getByText(/stays on this device and is not saved/)).toBeInTheDocument()
    expect(screen.getByText(/can miss one or count one too many.*not a medical check.*does not check if you move safely/)).toBeInTheDocument()
    expect(screen.getByText(/not counted from the front/)).toBeInTheDocument()
    for (const text of EXERCISE_SAFETY) expect(screen.getByText(text)).toBeInTheDocument()
    expect(camera.start).not.toHaveBeenCalled()
  })
  test('a tap brings Get ready into view and keeps the focus, but the arrow keys move nothing', async () => {
    const scroll = vi.fn()
    Object.assign(HTMLElement.prototype, { scrollIntoView: scroll })
    await show()
    const squats = screen.getByLabelText('Squats')
    squats.focus()
    fireEvent.click(squats, { detail: 1 })
    expect(scroll.mock.contexts).toEqual([screen.getByRole('heading', { name: 'Get ready' })])
    expect(squats).toHaveFocus()
    fireEvent.click(screen.getByLabelText('Push-ups'), { detail: 0 })
    expect(screen.getByLabelText('Push-ups')).toBeChecked()
    expect(scroll).toHaveBeenCalledTimes(1)
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
  })
  test('new terms come first, and Not now leads to Today', async () => {
    await show({ 'GET /auth/me': { user: { ...ME, terms_ok: false } } })
    expect(screen.getByRole('heading', { name: 'The terms have changed' })).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    fireEvent.click(button('Not now'))
    await wait(10)
    expect(screen.getByText('Home')).toBeInTheDocument()
    expect(camera.start).not.toHaveBeenCalled()
  })
  test('is closed without access', async () => {
    await show({}, false)
    expect(screen.getByText(/not available with your health answers/)).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })
})

describe('live', () => {
  test('counts down, then counts, and shows a hint only when it lasts', async () => {
    await live()
    expect(camera.start).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('number')).toHaveTextContent('5')
    frame(100, { reps: 3 })
    expect(reps.create).not.toHaveBeenCalled()
    await wait(5000)
    expect(reps.create).toHaveBeenCalledExactlyOnceWith('squat')
    now = { ...now, reps: 0 }
    frame(1000)
    expect(screen.getByTestId('number')).toHaveTextContent('0')
    frame(1100, { hint: 'go_lower' })
    expect(screen.queryByText('Go a little lower if it feels fine')).not.toBeInTheDocument()
    frame(1900)
    expect(screen.getByText('Go a little lower if it feels fine')).toBeInTheDocument()
    frame(2000, { reps: 1, hint: null })
    expect(screen.getByTestId('number')).toHaveTextContent('1')
    expect(screen.getByText('1 squat')).toHaveAttribute('role', 'status')
  })
  test('a double tap on Start does not cancel', async () => {
    await show()
    fireEvent.click(screen.getByLabelText('Squats'))
    await wait(500)
    fireEvent.click(button('Start'))
    fireEvent.click(button('Cancel'))
    await wait(10)
    expect(screen.getByTestId('number')).toBeInTheDocument()
  })
  test('Back stops the camera and lets the screen sleep', async () => {
    await live()
    expect(lock.request).toHaveBeenCalledWith('screen')
    lock.release.mockClear()
    fireEvent.click(button('Back'))
    expect(stop).toHaveBeenCalledTimes(1)
    await wait(0)
    expect(lock.release).toHaveBeenCalled()
    expect(screen.getByText('Home')).toBeInTheDocument()
  })
  test('leaving while the camera opens stops it at once', async () => {
    camera.start.mockImplementation((_video, _frame, _facing, { signal }: Options) => new Promise((_, fail) => signal.addEventListener('abort', () => {
      stop()
      fail(signal.reason)
    })))
    await live()
    expect(screen.getByText(/Opening the camera/)).toBeInTheDocument()
    fireEvent.click(button('Back'))
    expect(stop).toHaveBeenCalledTimes(1)
  })
  test('the background stops the camera and keeps the reps', async () => {
    await counting()
    frame(1000)
    frame(5000, { reps: 4 })
    hidden = true
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(stop).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading', { name: '4 squats' })).toBeInTheDocument()
    expect(screen.getByText(/because you left Evexia/)).toBeInTheDocument()
  })
  test('a camera that stops by itself before any rep leads back to the start', async () => {
    await counting()
    act(() => onEnd(new camera.PoseError('busy')))
    expect(screen.getByText(/stopped by itself\. Nothing was counted/)).toBeInTheDocument()
    expect(button('Start')).toBeInTheDocument()
  })
  test('ends at the most reps the server takes', async () => {
    await counting()
    frame(1000)
    frame(2000, { reps: 501 })
    expect(screen.getByRole('heading', { name: '500 squats' })).toBeInTheDocument()
  })
  test('works without Wake Lock', async () => {
    Reflect.deleteProperty(navigator, 'wakeLock')
    await counting()
    expect(button('Finish')).toBeInTheDocument()
  })
})

describe('camera problems', () => {
  test.each([
    ['denied', /not allowed/, true],
    ['no_camera', /No camera found/, true],
    ['busy', /camera is busy/, true],
    ['unsupported', /does not work here/, false],
    ['load', /did not load/, true],
  ])('%s has words and a way out', async (code, title, again) => {
    camera.start.mockRejectedValueOnce(new camera.PoseError(code))
    await live()
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' }) !== null).toBe(again)
    expect(button('Go to Today')).toBeInTheDocument()
    if (!again) return
    await press('Try again')
    expect(screen.getByTestId('number')).toHaveTextContent('5')
  })
})

describe('result', () => {
  const check = { exercise: 'push_up', reps: 12, seconds: 65 }
  test('a failed save is sent again with the same id', async () => {
    const api = await counted({ 'POST /activity/checks': 'offline' })
    expect(stop).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading', { name: '12 push-ups' })).toBeInTheDocument()
    expect(screen.getByText('in 1 min 5 s')).toBeInTheDocument()
    await press('Save')
    expect(screen.getByRole('alert')).toHaveTextContent('offline')
    api.set('POST /activity/checks', { id: 'c', at: '', ...check })
    await press('Save')
    const [first, second] = api.sent('POST /activity/checks')
    expect(first).toEqual({ client_id: expect.stringMatching(/^[0-9a-f-]{36}$/), ...check })
    expect(second).toEqual(first)
    expect(screen.getByText('Home 12 push-ups saved')).toBeInTheDocument()
  })
  test('a double tap on Finish does not save, and one on Save sends once', async () => {
    const api = await counting('Push-ups', { 'POST /activity/checks': () => new Promise(() => {}) })
    frame(1000)
    frame(2000, { reps: 2 })
    await wait(500)
    fireEvent.click(button('Finish'))
    fireEvent.click(button('Save'))
    await wait(500)
    expect(api.sent('POST /activity/checks')).toHaveLength(0)
    fireEvent.click(button('Save'))
    await wait(10)
    fireEvent.click(button('Saving'))
    await wait(10)
    expect(api.sent('POST /activity/checks')).toHaveLength(1)
  })
  test('0 reps cannot be saved', async () => {
    await counting()
    frame(1000)
    await press('Finish')
    expect(screen.getByRole('heading', { name: 'Nothing counted' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
    await press('Try again')
    expect(screen.getByLabelText('Squats')).toBeChecked()
  })
  test('the sample account can try but not save', async () => {
    await counted({ 'GET /auth/me': { user: { ...ME, is_demo: true, terms_ok: false } } })
    expect(screen.getByText(/sample account, so this is not saved/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })
  test('terms that changed during the check are asked, and the result waits', async () => {
    const api = await counted({ 'POST /activity/checks': new Failure(403, 'terms_needed'), 'POST /auth/terms': { user: ME } })
    api.set('GET /auth/me', { user: { ...ME, terms_ok: false } })
    await press('Save')
    await wait(50)
    fireEvent.click(screen.getByLabelText(/I agree to the terms/))
    fireEvent.click(button('Agree'))
    await wait(50)
    expect(screen.getByRole('heading', { name: '12 push-ups' })).toBeInTheDocument()
    await press('Save')
    const [first, second] = api.sent('POST /activity/checks')
    expect(second.client_id).toBe(first.client_id)
  })
  test('a refusal from the server is shown', async () => {
    await counted({ 'POST /activity/checks': new Failure(403, 'not_available', 'Not available.') })
    await press('Save')
    expect(screen.getByRole('alert')).toHaveTextContent('Not available.')
  })
})

describe('plank', () => {
  const RUN = { holding: true, hint: null }
  const shown = () => screen.getByTestId('number').parentElement!
  test('shows a running and a paused time, and saves seconds without reps', async () => {
    const api = await counting('Plank', { 'POST /activity/checks': {} })
    expect(reps.create).not.toHaveBeenCalled()
    held(1000, { ms: 0, holding: false, hint: null })
    expect(screen.getByText('Get into position')).toBeInTheDocument()
    held(66_000, { ms: 65_400, ...RUN })
    expect(screen.getByTestId('number')).toHaveTextContent('1:05')
    expect(screen.getByText('Holding. The time is running.')).toBeInTheDocument()
    expect(shown()).not.toHaveTextContent('Paused')
    held(67_000, { ms: 65_400, holding: false, hint: 'knees_up' })
    expect(screen.getByText('Paused. Lift your knees, or rest')).toBeInTheDocument()
    expect(shown()).toHaveTextContent('Paused')
    await press('Finish')
    expect(screen.getByRole('heading', { name: 'Plank for 1 min 5 s' })).toBeInTheDocument()
    await press('Save')
    expect(api.sent('POST /activity/checks')).toMatchObject([{ exercise: 'plank', reps: null, seconds: 65 }])
  })
  test('nothing is called paused before the first second', async () => {
    await counting('Plank')
    held(1000, { ms: 0, holding: false, hint: 'knees_up' })
    held(1500, { ms: 0, holding: false, hint: 'knees_up' })
    expect(screen.getByText('Lift your knees, or rest')).toBeInTheDocument()
    held(2000, { ms: 700, ...RUN })
    held(2100, { ms: 800, holding: false, hint: 'get_down' })
    expect(screen.getByText('Get into position')).toBeInTheDocument()
    expect(screen.queryByText(/Paused/)).not.toBeInTheDocument()
  })
  test('a hidden status says the time every 10 seconds', async () => {
    await counting('Plank')
    held(1000, { ms: 9900, ...RUN })
    expect(screen.queryByText('9 seconds')).not.toBeInTheDocument()
    held(2000, { ms: 10_000, ...RUN })
    expect(screen.getByText('10 seconds')).toHaveAttribute('role', 'status')
    held(3000, { ms: 19_900, ...RUN })
    expect(screen.getByText('10 seconds')).toBeInTheDocument()
    held(4000, { ms: 70_000, ...RUN })
    expect(screen.getByText('1 min 10 s')).toHaveAttribute('role', 'status')
  })
  test('vibrates when the time starts and pauses', async () => {
    const vibrate = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate })
    await counting('Plank')
    held(1000, { ms: 0, holding: false, hint: null })
    expect(vibrate).not.toHaveBeenCalled()
    held(2000, { ms: 1000, ...RUN })
    held(3000, { ms: 2000, ...RUN })
    expect(vibrate.mock.calls).toEqual([[80]])
    held(4000, { ms: 2000, holding: false, hint: 'straight' })
    expect(vibrate).toHaveBeenCalledTimes(2)
  })
})

describe('finishing', () => {
  test('the back arrow keeps what was counted', async () => {
    await counting()
    frame(1000)
    frame(5000, { reps: 4 })
    fireEvent.click(button('Back'))
    expect(stop).toHaveBeenCalledTimes(1)
    // The second tap of a double tap must not throw the result away.
    fireEvent.click(button('Back'))
    expect(screen.getByRole('heading', { name: '4 squats' })).toBeInTheDocument()
    await press('Back')
    expect(screen.getByText('Home')).toBeInTheDocument()
  })
  test('the back arrow before counting leads to Today', async () => {
    await live()
    fireEvent.click(button('Back'))
    expect(screen.getByText('Home')).toBeInTheDocument()
  })
  test('a tap meant for Cancel does not finish, and the button keeps focus', async () => {
    await live()
    await wait(4900)
    button('Cancel').focus()
    await wait(200)
    expect(button('Finish')).toHaveFocus()
    fireEvent.click(button('Finish'))
    expect(button('Finish')).toBeInTheDocument()
    await press('Finish')
    expect(screen.getByRole('heading', { name: 'Nothing counted' })).toBeInTheDocument()
  })
})

describe('a tilted phone', () => {
  test('stops the timer, says so, and the tilted time is not counted', async () => {
    await counting('Plank')
    held(1000, { ms: 0, holding: false, hint: null })
    held(3000, { ms: 2000, holding: true, hint: null })
    level.tilted = true
    held(4000, { ms: 9000, holding: true, hint: null })
    held(9000, { ms: 9000, holding: true, hint: null })
    expect(holds.push).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Paused. Stand the phone straight up')).toBeInTheDocument()
    expect(screen.getByTestId('number')).toHaveTextContent('0:02')
    level.tilted = false
    held(9100, { ms: 2100, holding: true, hint: null })
    // The timer must not see the gap, or it would count it.
    expect(holds.push.mock.lastCall![1]).toBe(3100)
    expect(screen.getByText('Holding. The time is running.')).toBeInTheDocument()
  })
  test('stops the counting of reps', async () => {
    await counting()
    frame(1000, { reps: 1 })
    level.tilted = true
    frame(2000, { reps: 2 })
    frame(2500, { reps: 2 })
    expect(screen.getByTestId('number')).toHaveTextContent('1')
    expect(screen.getByText('Stand the phone straight up')).toBeInTheDocument()
  })
  test.each(['Finish', 'Back'])('%s stops watching', async (name) => {
    await counting()
    await press(name)
    expect(level.stop).toHaveBeenCalledTimes(level.watch.mock.calls.length)
  })
  test.each(['Cancel', 'Back'])('%s in the countdown stops watching', async (name) => {
    await live()
    await press(name)
    expect(level.stop).toHaveBeenCalledTimes(level.watch.mock.calls.length)
  })
  test('a camera problem stops watching', async () => {
    camera.start.mockRejectedValueOnce(new camera.PoseError('busy'))
    await live()
    expect(level.stop).toHaveBeenCalledTimes(level.watch.mock.calls.length)
  })
})

describe('sound', () => {
  let open: number
  let made: number
  const tones = vi.fn()
  beforeEach(() => {
    open = made = 0
    tones.mockClear()
    const knob = () => ({ setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() })
    vi.stubGlobal('AudioContext', class {
      currentTime = 0
      destination = {}
      constructor() {
        open++
        made++
      }
      resume = async () => {}
      close = async () => void open--
      createGain = () => ({ gain: knob(), connect: vi.fn() })
      createOscillator = () => ({ type: '', frequency: { value: 0 }, connect: (to: unknown) => to, start: tones, stop: vi.fn() })
    })
  })
  test('opens with the Start tap, ticks once for each rep, and closes at the end', async () => {
    await show()
    fireEvent.click(screen.getByLabelText('Squats'))
    expect(screen.getByLabelText('Sound')).toBeChecked()
    expect(made).toBe(0)
    await wait(500)
    fireEvent.click(button('Start'))
    expect(open).toBe(1)
    await wait(5010)
    frame(1000)
    expect(tones).not.toHaveBeenCalled()
    frame(2000, { reps: 1 })
    frame(2100)
    expect(tones).toHaveBeenCalledTimes(1)
    frame(3000, { reps: 2 })
    expect(tones).toHaveBeenCalledTimes(2)
    await press('Finish')
    expect([made, open]).toEqual([1, 0])
  })
  test('sounds when a plank starts, pauses and goes on', async () => {
    await counting('Plank')
    let before = 0
    const more = () => {
      const news = tones.mock.calls.length > before
      before = tones.mock.calls.length
      return news
    }
    held(1000, { ms: 0, holding: false, hint: null })
    expect(more()).toBe(false)
    held(2000, { ms: 1000, holding: true, hint: null })
    expect(more()).toBe(true)
    held(3000, { ms: 2000, holding: true, hint: null })
    expect(more()).toBe(false)
    held(4000, { ms: 2000, holding: false, hint: 'straight' })
    expect(more()).toBe(true)
    held(5000, { ms: 2500, holding: true, hint: null })
    expect(more()).toBe(true)
  })
  test.each(['Cancel', 'Back'])('%s closes it', async (name) => {
    await live()
    expect(open).toBe(1)
    await press(name)
    expect(open).toBe(0)
  })
  test('off is remembered and makes nothing', async () => {
    await show()
    fireEvent.click(screen.getByLabelText('Squats'))
    fireEvent.click(screen.getByLabelText('Sound'))
    await press('Start')
    expect(made).toBe(0)
    await press('Cancel')
    expect(screen.getByLabelText('Sound')).not.toBeChecked()
  })
})
