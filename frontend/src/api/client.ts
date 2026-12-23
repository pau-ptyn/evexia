/** An error whose message can be shown to the user as it is. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  /** Names of the rejected fields, when the server gives them. */
  readonly fields: string[]

  constructor(status: number, code: string, message: string, fields: string[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields
  }
}

const OFFLINE = 'You are offline, or Evexia cannot be reached. Check your internet and try again.'
const BROKEN = 'Evexia had a problem. Please try again in a minute.'

export const isSignedOut = (e: unknown) => e instanceof ApiError && e.status === 401 && e.code === 'not_signed_in'
/** No answer from Evexia itself: no internet, or the server is still starting. */
export const isNoAnswer = (e: unknown) => e instanceof ApiError && (e.code === 'offline' || e.code === 'server_down')

async function errorFrom(response: Response) {
  try {
    const { error } = await response.json()
    if (error?.code && error.message) return new ApiError(response.status, error.code, error.message, error.fields)
  } catch {
    // Not our own answer, such as a page from the host while the server starts.
  }
  return new ApiError(response.status, response.status >= 500 ? 'server_down' : 'unknown', BROKEN)
}

/** The Android app is not on the same address as the API, so it is built with the full one. */
const SERVER: string = import.meta.env.VITE_API_URL ?? ''
const APP = SERVER ? { 'X-Evexia-App': 'android' } : undefined

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
}

/** The answer when it is a good one. Everything else is an ApiError. */
async function send(path: string, { method = 'GET', body, signal }: Options): Promise<Response> {
  const form = body instanceof FormData
  let response: Response
  try {
    response = await fetch(`${SERVER}/api${path}`, {
      method,
      signal,
      credentials: SERVER ? 'include' : 'same-origin',
      headers: body === undefined || form ? APP : { ...APP, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new ApiError(0, 'offline', OFFLINE)
  }
  if (!response.ok) throw await errorFrom(response)
  return response
}

export async function api<T = void>(path: string, options: Options = {}): Promise<T> {
  const response = await send(path, options)
  if (response.status === 204) return undefined as T
  try {
    return (await response.json()) as T
  } catch {
    throw new ApiError(response.status, 'server_down', BROKEN)
  }
}

/** A picture that only a signed-in person may see. An <img> with the address does not work in the Android app. */
export async function blob(path: string, options: Options = {}): Promise<Blob> {
  const response = await send(path, options)
  try {
    return await response.blob()
  } catch (e) {
    if (options.signal?.aborted) throw e
    throw new ApiError(0, 'offline', OFFLINE)
  }
}

export const post = <T = void>(path: string, body?: unknown) => api<T>(path, { method: 'POST', body })
