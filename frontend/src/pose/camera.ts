import type { Point } from './types.ts'

export type PoseErrorCode = 'denied' | 'no_camera' | 'busy' | 'unsupported' | 'load'

export class PoseError extends Error {
  code: PoseErrorCode
  constructor(code: PoseErrorCode, options?: ErrorOptions) {
    super(`Body tracking: ${code}`, options)
    this.name = 'PoseError'
    this.code = code
  }
}

export type ToWorker = { picture: ImageBitmap; timeMs: number }
export type FromWorker =
  | { type: 'ready'; delegate: 'GPU' | 'CPU' }
  | { type: 'pose'; points: Point[] | null; timeMs: number }
  | { type: 'error'; code: PoseErrorCode; message: string }

type Options = {
  /** Cancels the start. The promise then fails with an AbortError. After the start it does the same as stop(). */
  signal?: AbortSignal
  /** Tracking ended by itself: null when the page was hidden, or the error. Not called for stop() or the signal. */
  onEnd?: (error: PoseError | null) => void
}

const CODES: Record<string, PoseErrorCode> = {
  NotAllowedError: 'denied',
  SecurityError: 'denied',
  NotFoundError: 'no_camera',
  OverconstrainedError: 'no_camera',
  NotReadableError: 'busy',
  AbortError: 'busy',
}

const canRun = () =>
  !!navigator.mediaDevices?.getUserMedia && [typeof Worker, typeof WebAssembly, typeof OffscreenCanvas, typeof createImageBitmap].every((t) => t !== 'undefined')

const openCamera = (facing: 'user' | 'environment') =>
  navigator.mediaDevices
    .getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } } })
    .catch((cause: unknown) => {
      throw new PoseError(CODES[(cause as Error | null)?.name ?? ''] ?? 'no_camera', { cause })
    })

/**
 * Shows the camera in `video` and gives the body points of each new frame. Frames stay in memory on this device:
 * they are never saved or sent. Points are for the camera's own picture, not for a mirrored one.
 */
export async function startPose(
  video: HTMLVideoElement,
  onFrame: (points: Point[] | null, timeMs: number, aspect: number) => void,
  facing: 'user' | 'environment' = 'user',
  { signal, onEnd }: Options = {},
): Promise<{ stop(): void }> {
  signal?.throwIfAborted()
  if (!canRun()) throw new PoseError('unsupported')

  const stream = await openCamera(facing)
  const tracks = stream.getTracks()
  let worker: Worker | undefined
  let stopped = false
  let started = false
  let failStart: (reason: unknown) => void = () => {}

  const stop = () => {
    if (stopped) return
    stopped = true
    document.removeEventListener('visibilitychange', onHidden)
    signal?.removeEventListener('abort', onAbort)
    worker?.terminate()
    for (const track of tracks) track.stop()
    if (video.srcObject === stream) {
      video.pause()
      video.srcObject = null
    }
  }
  const end = (error: PoseError | null) => {
    if (stopped) return
    stop()
    if (started) onEnd?.(error)
    else failStart(error ?? new DOMException('The page was hidden', 'AbortError'))
  }
  const onHidden = () => document.hidden && end(null)
  const onAbort = () => {
    stop()
    failStart(signal!.reason)
  }

  let busy = true // one frame at a time: frames that come while one is read are skipped, never kept
  let aspect = 1
  let last = 0
  const read = async () => {
    if (busy || !video.videoWidth) return
    busy = true
    const timeMs = Math.max(performance.now(), last + 1) // MediaPipe needs a later time for each frame
    last = timeMs
    aspect = video.videoWidth / video.videoHeight
    try {
      const picture = await createImageBitmap(video)
      if (stopped) picture.close()
      else worker!.postMessage({ picture, timeMs } satisfies ToWorker, [picture])
    } catch {
      busy = false // no picture this time, the next frame tries again
    }
  }
  let seen = -1
  const watch = () => {
    if (stopped) return
    if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(watch)
    else requestAnimationFrame(watch)
    if (video.currentTime === seen) return
    seen = video.currentTime
    void read()
  }

  try {
    await new Promise<void>((resolve, reject) => {
      failStart = reject
      if (signal?.aborted) return onAbort()
      if (document.hidden) return end(null)
      signal?.addEventListener('abort', onAbort)
      document.addEventListener('visibilitychange', onHidden)
      for (const track of tracks) track.addEventListener('ended', () => end(new PoseError('busy')))

      video.muted = true
      video.playsInline = true
      video.srcObject = stream
      const playing = video.play()

      worker = new Worker(new URL('./camera.worker.ts', import.meta.url), { type: 'module' })
      worker.onerror = (event) => end(new PoseError('load', { cause: event.message }))
      worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        if (stopped) return
        if (data.type === 'error') end(new PoseError(data.code, { cause: data.message }))
        else if (data.type === 'ready') playing.then(resolve, (cause: unknown) => end(new PoseError('load', { cause })))
        else {
          busy = false
          onFrame(data.points, data.timeMs, aspect)
        }
      }
      playing.catch(() => {}) // handled when the worker is ready
    })
  } catch (error) {
    stop()
    throw error
  }
  started = true
  busy = false
  watch()
  return { stop }
}
