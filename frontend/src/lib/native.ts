/** The parts of the Android app's plugins that we use. The app itself puts them on the window, so the website needs no package. */
interface Plugins {
  App: {
    addListener(event: 'backButton', listener: (event: { canGoBack: boolean }) => void): { remove(): Promise<void> }
    minimizeApp(): Promise<void>
  }
  Filesystem: { writeFile(options: { path: string; data: string; directory: 'CACHE'; encoding: 'utf8' }): Promise<{ uri: string }> }
  Share: { share(options: { title: string; files: string[] }): Promise<unknown> }
}

declare global {
  interface Window {
    Capacitor?: { isNativePlatform(): boolean; Plugins: Plugins }
  }
}

const plugins = () => (window.Capacitor?.isNativePlatform() ? window.Capacitor.Plugins : undefined)

/** True only inside the Android app. */
export const isApp = () => plugins() !== undefined

/** Screens where the back button leaves the app. */
const ROOTS = ['/', '/calendar', '/progress', '/welcome']

function goBack(canGoBack: boolean) {
  if (canGoBack && !ROOTS.includes(window.location.pathname)) window.history.back()
  // Not exitApp: that would lose a half-made meal, or a recovery code that is shown only once.
  else void plugins()?.App.minimizeApp()
}

/** Listens to Android's back button. Gives back a function that stops listening. Does nothing in a browser. */
export function onBack(handler: (canGoBack: boolean) => void = goBack): () => void {
  const listener = plugins()?.App.addListener('backButton', ({ canGoBack }) => handler(canGoBack))
  return () => void listener?.remove()
}

/** Downloads a JSON file, or in the app opens the share sheet with it. False when the person closed the share sheet. */
export async function saveFile(name: string, text: string): Promise<boolean> {
  const app = plugins()
  if (!app) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: name }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return true
  }
  const { uri } = await app.Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' })
  try {
    await app.Share.share({ title: name, files: [uri] })
    return true
  } catch (e) {
    if (e instanceof Error && e.message === 'Share canceled') return false // the exact words of Capacitor's SharePlugin.java
    throw e
  }
}
