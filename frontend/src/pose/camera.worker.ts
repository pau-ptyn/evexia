import { PoseLandmarker } from '@mediapipe/tasks-vision'
import loaderUrl from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url'
import wasmUrl from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url'
import type { FromWorker, ToWorker } from './camera.ts'

const MODEL = '/pose/pose_landmarker_lite.v1.task'
/** A GPU that needs longer than this for one empty picture is not a real one, and the CPU is faster. */
const SLOW_MS = 200

// MediaPipe posts usage numbers to odml.pa.googleapis.com and has no setting for it. Google's answer is to block
// the host (github.com/google-ai-edge/mediapipe/issues/6291). This worker only ever needs our own files.
const ownFetch = self.fetch.bind(self)
self.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input, self.location.href)
  return url.origin === self.location.origin ? ownFetch(input, init) : Promise.reject(new TypeError('Blocked: not our own address'))
}

const send = (message: FromWorker) => (self as unknown as { postMessage(m: FromWorker): void }).postMessage(message)

let model: Uint8Array
let landmarker: PoseLandmarker
let delegate: 'GPU' | 'CPU' = 'GPU'

async function create() {
  // The loader gives its factory once per import, so a second try needs its own address.
  const wasmLoaderPath = new URL(`${loaderUrl}${loaderUrl.includes('?') ? '&' : '?'}${delegate}`, self.location.href).href
  landmarker = await PoseLandmarker.createFromOptions(
    { wasmLoaderPath, wasmBinaryPath: new URL(wasmUrl, self.location.href).href },
    { baseOptions: { modelAssetBuffer: model, delegate }, runningMode: 'VIDEO', numPoses: 1 },
  )
  // Empty pictures show now, not on the first real frame, if this device's GPU cannot do it. The first one also sets up the GPU.
  const empty = new OffscreenCanvas(64, 64)
  empty.getContext('2d')!.fillRect(0, 0, 64, 64)
  landmarker.detectForVideo(empty, 0)
  const start = performance.now()
  landmarker.detectForVideo(empty, 1)
  if (delegate === 'GPU' && performance.now() - start > SLOW_MS) {
    landmarker.close()
    throw new Error('Slow GPU')
  }
}

async function switchToCpu() {
  delegate = 'CPU'
  await create()
}

async function load() {
  // MediaPipe puts each picture in through WebGL, also when the CPU does the work.
  const canvas = new OffscreenCanvas(1, 1)
  if (!canvas.getContext('webgl2') && !canvas.getContext('webgl')) return send({ type: 'error', code: 'unsupported', message: 'No WebGL' })
  const answer = await fetch(MODEL)
  if (!answer.ok) throw new Error(`Model: ${answer.status}`)
  model = new Uint8Array(await answer.arrayBuffer())
  await create().catch(switchToCpu)
  send({ type: 'ready', delegate })
}

async function read({ picture, timeMs }: ToWorker) {
  try {
    const found = landmarker.detectForVideo(picture, timeMs).landmarks[0]
    send({ type: 'pose', timeMs, points: found?.map(({ x, y, z, visibility }) => ({ x, y, z, visibility })) ?? null })
  } catch (error) {
    if (delegate === 'CPU') throw error
    await switchToCpu() // the GPU was lost while running
    send({ type: 'pose', timeMs, points: null })
  } finally {
    picture.close()
  }
}

const failed = (error: unknown) => send({ type: 'error', code: 'load', message: String(error) })
self.onmessage = (event: MessageEvent<ToWorker>) => void read(event.data).catch(failed)
load().catch(failed)
