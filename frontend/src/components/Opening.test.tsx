import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import App from '../App'
import { Failure, serve } from '../test/server'
import { COVER_MS, LIMIT_MS, OPENING_MS, WHOLE_MS } from './Opening'

const OUT = { 'GET /auth/me': new Failure(401, 'not_signed_in') }
const FRAMES = 60 // a few frames: the first paint, rounding to whole frames, the first screen being painted
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
/** React works at the end of each step, so the change to the first screen needs a step of its own. */
const uncover = () => pass(FRAMES)
const isLoading = () => screen.queryAllByRole('status').some((e) => e.textContent === 'Loading')
const start = () => screen.queryByRole('button', { name: 'Get started' })

beforeEach(() => {
  vi.useFakeTimers()
  window.history.replaceState(null, '', '/')
})
afterEach(() => window.history.replaceState(null, '', '/'))

/** Frames that come only when the test says so, as on a slow phone or in the background. */
function slowPhone() {
  let waiting: FrameRequestCallback[] = []
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => waiting.push(f))
  vi.stubGlobal('cancelAnimationFrame', () => (waiting = []))
  let now = 0
  return (count: number, ms: number) =>
    act(() => {
      for (let i = 0; i < count; i++) {
        now += ms
        const due = waiting
        waiting = []
        due.forEach((f) => f(now))
      }
    })
}

describe('opening the app', () => {
  test('shows the jumper for 2 seconds, and loads the account meanwhile', async () => {
    expect(OPENING_MS).toBe(2000)
    const api = serve(OUT)
    render(<App />)
    await pass(OPENING_MS - 1)
    expect(api.calls.map((c) => c.path)).toContain('/auth/me')
    expect(isLoading()).toBe(true)
    expect(start()).toBeNull()
    await pass(1 + FRAMES)
    expect(start()).toBeInTheDocument()
    await uncover()
    expect(isLoading()).toBe(false)
  })

  test('with reduced motion the time is the same', async () => {
    vi.stubGlobal('matchMedia', (media: string) => Object.assign(new EventTarget(), { media, matches: media.includes('reduce') }))
    serve(OUT)
    render(<App />)
    await pass(OPENING_MS - 1)
    expect(start()).toBeNull()
    await pass(1 + FRAMES)
    expect(start()).toBeInTheDocument()
    await uncover()
    expect(isLoading()).toBe(false)
  })

  test('stays until a slow account is there', async () => {
    let answer: (value: unknown) => void = () => {}
    serve({ 'GET /auth/me': () => new Promise((done) => (answer = done)) })
    render(<App />)
    await pass(OPENING_MS + LIMIT_MS)
    expect(screen.getByRole('status')).toHaveTextContent('Waking up the server')
    answer(OUT['GET /auth/me'])
    await pass(FRAMES)
    expect(start()).toBeInTheDocument()
  })

  test('a failure shows the problem after the 2 seconds, without loading again', async () => {
    const api = serve({ 'GET /auth/me': new Failure(400, 'odd', 'This did not work.') })
    render(<App />)
    await pass(OPENING_MS - 1)
    expect(screen.queryByRole('alert')).toBeNull()
    await pass(1 + FRAMES)
    expect(screen.getByRole('alert')).toHaveTextContent('This did not work.')
    expect(api.calls).toHaveLength(1)
  })

  test('a signed-in person sees Today next, not a second loading screen', async () => {
    serve()
    render(<App />)
    await pass(OPENING_MS + FRAMES)
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
    await uncover()
    expect(isLoading()).toBe(false)
  })

  test('a late end of the stitching keeps the screen, and the whole jumper rests', async () => {
    const frames = slowPhone()
    serve(OUT)
    render(<App />)
    await frames(3, 16)
    await pass(OPENING_MS + 1000)
    expect(start()).toBeNull()
    await frames(200, 16)
    await pass(WHOLE_MS - 1)
    expect(start()).toBeNull()
    await pass(1)
    expect(start()).toBeInTheDocument()
    await pass(COVER_MS)
    await uncover()
    expect(isLoading()).toBe(false)
  })

  test('the time limit frees it when no frame is drawn, such as in the background', async () => {
    slowPhone()
    serve(OUT)
    render(<App />)
    await pass(LIMIT_MS - 1)
    expect(start()).toBeNull()
    await pass(1)
    expect(start()).toBeInTheDocument()
    await pass(COVER_MS)
    await uncover()
    expect(isLoading()).toBe(false)
  })
})
