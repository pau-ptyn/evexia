import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { PoseError, startPose, type FromWorker } from './camera.ts'

class FakeWorker {
  static all: FakeWorker[] = []
  onmessage: ((event: { data: FromWorker }) => void) | null = null
  onerror: ((event: { message: string }) => void) | null = null
  postMessage = vi.fn()
  terminate = vi.fn()
  constructor() {
    FakeWorker.all.push(this)
  }
}

const picture = { close: vi.fn() }
let track: EventTarget & { stop: ReturnType<typeof vi.fn> }
let getUserMedia: ReturnType<typeof vi.fn>
let video: HTMLVideoElement
let hidden = false
let nextFrame: () => void

const settle = () => new Promise((done) => setTimeout(done))
const worker = async () => {
  await vi.waitFor(() => expect(FakeWorker.all).toHaveLength(1))
  return FakeWorker.all[0]
}
const ready = async () => (await worker()).onmessage!({ data: { type: 'ready', delegate: 'GPU' } })
const hide = () => {
  hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  FakeWorker.all = []
  hidden = false
  picture.close.mockClear()
  track = Object.assign(new EventTarget(), { stop: vi.fn() })
  getUserMedia = vi.fn(async () => ({ getTracks: () => [track] }))
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
  vi.stubGlobal('Worker', FakeWorker)
  vi.stubGlobal('OffscreenCanvas', class {})
  vi.stubGlobal('createImageBitmap', vi.fn(async () => picture))
  let time = 0
  let onVideoFrame = () => {}
  nextFrame = () => {
    time += 1 / 30
    onVideoFrame()
  }
  video = Object.assign(document.createElement('video'), {
    play: vi.fn(async () => {}),
    pause: vi.fn(),
    requestVideoFrameCallback: (done: () => void) => ((onVideoFrame = done), 1),
  })
  Object.defineProperties(video, { videoWidth: { value: 640 }, videoHeight: { value: 480 }, currentTime: { get: () => time }, srcObject: { value: null, writable: true } })
})
afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(document, 'hidden')
  Reflect.deleteProperty(navigator, 'mediaDevices')
})

test('asks for the front camera, a small picture and no sound', async () => {
  const starting = startPose(video, vi.fn())
  await ready()
  await starting
  expect(getUserMedia).toHaveBeenCalledWith({
    audio: false,
    video: expect.objectContaining({ facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } }),
  })
})

test.each([
  ['NotAllowedError', 'denied'],
  ['NotFoundError', 'no_camera'],
  ['OverconstrainedError', 'no_camera'],
  ['NotReadableError', 'busy'],
])('camera error %s is %s', async (name, code) => {
  getUserMedia.mockRejectedValue(new DOMException('', name))
  await expect(startPose(video, vi.fn())).rejects.toMatchObject({ name: 'PoseError', code })
  expect(FakeWorker.all).toHaveLength(0)
})

test('a browser without a camera interface is unsupported', async () => {
  Reflect.deleteProperty(navigator, 'mediaDevices')
  await expect(startPose(video, vi.fn())).rejects.toMatchObject({ code: 'unsupported' })
})

test('reads one new frame at a time and skips the rest', async () => {
  const onFrame = vi.fn()
  const starting = startPose(video, onFrame)
  await ready()
  await starting
  const { postMessage, onmessage } = await worker()
  await settle()
  expect(postMessage).toHaveBeenCalledTimes(1)
  nextFrame()
  nextFrame()
  await settle()
  expect(postMessage).toHaveBeenCalledTimes(1)

  const { timeMs } = postMessage.mock.calls[0][0]
  onmessage!({ data: { type: 'pose', points: null, timeMs } })
  expect(onFrame).toHaveBeenCalledExactlyOnceWith(null, timeMs, 640 / 480)
  await settle()
  expect(postMessage).toHaveBeenCalledTimes(1) // free again, but there is no new frame yet
  nextFrame()
  await settle()
  expect(postMessage).toHaveBeenCalledTimes(2)
  expect(postMessage.mock.calls[1][0].timeMs).toBeGreaterThan(timeMs)
})

test('stop() turns the camera off, and a late answer is dropped', async () => {
  const onFrame = vi.fn()
  const onEnd = vi.fn()
  const starting = startPose(video, onFrame, 'user', { onEnd })
  await ready()
  const { stop } = await starting
  const { terminate, onmessage } = await worker()
  stop()
  stop()
  onmessage!({ data: { type: 'pose', points: null, timeMs: 1 } })
  expect(track.stop).toHaveBeenCalledTimes(1)
  expect(terminate).toHaveBeenCalledTimes(1)
  expect(video.srcObject).toBeNull()
  expect(onFrame).not.toHaveBeenCalled()
  expect(onEnd).not.toHaveBeenCalled()
})

test('a hidden page turns the camera off', async () => {
  const onEnd = vi.fn()
  const starting = startPose(video, vi.fn(), 'user', { onEnd })
  await ready()
  await starting
  hide()
  expect(track.stop).toHaveBeenCalledTimes(1)
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(null)
})

test('a lost camera is told once', async () => {
  const onEnd = vi.fn()
  const starting = startPose(video, vi.fn(), 'user', { onEnd })
  await ready()
  await starting
  track.dispatchEvent(new Event('ended'))
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ code: 'busy' }))
  expect(track.stop).toHaveBeenCalledTimes(1)
})

test('a model that does not load is a load error and turns the camera off', async () => {
  const starting = startPose(video, vi.fn())
  const { onmessage, terminate } = await worker()
  onmessage!({ data: { type: 'error', code: 'load', message: 'Model: 500' } })
  await expect(starting).rejects.toBeInstanceOf(PoseError)
  await expect(starting).rejects.toMatchObject({ code: 'load' })
  expect(track.stop).toHaveBeenCalledTimes(1)
  expect(terminate).toHaveBeenCalledTimes(1)
})

test('cancel while the model loads', async () => {
  const cancel = new AbortController()
  const starting = startPose(video, vi.fn(), 'user', { signal: cancel.signal })
  const { terminate } = await worker()
  cancel.abort()
  await expect(starting).rejects.toMatchObject({ name: 'AbortError' })
  expect(track.stop).toHaveBeenCalledTimes(1)
  expect(terminate).toHaveBeenCalledTimes(1)
})

test('cancel while the person is still asked for the camera', async () => {
  let allow: (stream: unknown) => void = () => {}
  getUserMedia.mockReturnValue(new Promise((done) => (allow = done)))
  const cancel = new AbortController()
  const starting = startPose(video, vi.fn(), 'user', { signal: cancel.signal })
  cancel.abort()
  allow({ getTracks: () => [track] })
  await expect(starting).rejects.toMatchObject({ name: 'AbortError' })
  expect(track.stop).toHaveBeenCalledTimes(1)
  expect(FakeWorker.all).toHaveLength(0)
})
