import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { isApp, onBack, saveFile } from './native'

type Back = (event: { canGoBack: boolean }) => void

/** The same shape that Capacitor's native-bridge.js and JSExport.java put on the window. */
function fakeApp() {
  const heard: Back[] = []
  const App = {
    addListener: vi.fn((_event: string, listener: Back) => {
      heard.push(listener)
      return { remove: async () => void heard.splice(heard.indexOf(listener), 1) }
    }),
    minimizeApp: vi.fn(async () => {}),
  }
  const Filesystem = { writeFile: vi.fn(async (_options: object) => ({ uri: 'file:///data/user/0/com.evexia.app/cache/a.json' })) }
  const Share = { share: vi.fn(async (_options: object) => ({ activityType: '' })) }
  vi.stubGlobal('Capacitor', { isNativePlatform: () => true, Plugins: { App, Filesystem, Share } })
  return { App, Filesystem, Share, press: (canGoBack: boolean) => [...heard].forEach((listener) => listener({ canGoBack })) }
}

afterEach(() => {
  vi.restoreAllMocks()
  window.history.replaceState(null, '', '/')
})

describe('isApp', () => {
  test('is false in a browser', () => expect(isApp()).toBe(false))
  test('is false when Capacitor runs on the web', () => {
    vi.stubGlobal('Capacitor', { isNativePlatform: () => false, Plugins: {} })
    expect(isApp()).toBe(false)
  })
  test('is true in the app', () => {
    fakeApp()
    expect(isApp()).toBe(true)
  })
})

describe('onBack', () => {
  let back: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
  })

  test('does nothing in a browser', () => expect(() => onBack()()).not.toThrow())

  test('goes back from an inner screen', () => {
    const app = fakeApp()
    onBack()
    expect(app.App.addListener).toHaveBeenCalledWith('backButton', expect.any(Function))
    window.history.replaceState(null, '', '/settings/data')
    app.press(true)
    expect(back).toHaveBeenCalledOnce()
    expect(app.App.minimizeApp).not.toHaveBeenCalled()
  })

  test.each(['/', '/calendar', '/progress', '/welcome'])('leaves the app from %s, even with history', (path) => {
    const app = fakeApp()
    onBack()
    window.history.replaceState(null, '', `${path}?day=2026-12-23`)
    app.press(true)
    expect(app.App.minimizeApp).toHaveBeenCalledOnce()
    expect(back).not.toHaveBeenCalled()
  })

  test('leaves the app when there is nothing to go back to', () => {
    const app = fakeApp()
    onBack()
    window.history.replaceState(null, '', '/login')
    app.press(false)
    expect(app.App.minimizeApp).toHaveBeenCalledOnce()
    expect(back).not.toHaveBeenCalled()
  })

  test('uses the given handler instead, until it is removed', () => {
    const app = fakeApp()
    const handler = vi.fn()
    const stop = onBack(handler)
    app.press(true)
    expect(handler).toHaveBeenCalledExactlyOnceWith(true)
    expect(app.App.minimizeApp).not.toHaveBeenCalled()
    stop()
    app.press(true)
    expect(handler).toHaveBeenCalledOnce()
  })
})

describe('saveFile', () => {
  test('in the app, writes text to the cache and shares that file', async () => {
    const app = fakeApp()
    expect(await saveFile('a.json', '{"dish":"piña"}')).toBe(true)
    expect(app.Filesystem.writeFile).toHaveBeenCalledWith({ path: 'a.json', data: '{"dish":"piña"}', directory: 'CACHE', encoding: 'utf8' })
    expect(app.Share.share).toHaveBeenCalledWith({ title: 'a.json', files: ['file:///data/user/0/com.evexia.app/cache/a.json'] })
  })

  test('a cancelled share sheet is not an error', async () => {
    fakeApp().Share.share.mockRejectedValue(new Error('Share canceled'))
    expect(await saveFile('a.json', '{}')).toBe(false)
  })

  test('other share and write errors are passed on', async () => {
    const app = fakeApp()
    app.Share.share.mockRejectedValue(new Error("Can't share while sharing is in progress"))
    await expect(saveFile('a.json', '{}')).rejects.toThrow('in progress')
    app.Filesystem.writeFile.mockRejectedValue(new Error('No space left'))
    await expect(saveFile('a.json', '{}')).rejects.toThrow('No space left')
  })

  test('in a browser, downloads the file', async () => {
    vi.useFakeTimers()
    const create = vi.fn((_blob: Blob) => 'blob:a')
    const revoke = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }))
    let link = { href: '', download: '' }
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      link = { href: this.href, download: this.download }
    })
    expect(await saveFile('a.json', '{}')).toBe(true)
    expect(link).toEqual({ href: 'blob:a', download: 'a.json' })
    expect(create.mock.calls[0][0]).toMatchObject({ type: 'application/json', size: 2 })
    expect(revoke).not.toHaveBeenCalled()
    vi.advanceTimersByTime(10_000)
    expect(revoke).toHaveBeenCalledWith('blob:a')
  })
})
