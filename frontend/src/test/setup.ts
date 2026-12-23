import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import { clearDraft } from '../lib/draft'

window.scrollTo = () => {}
// Tests see the phone layout. jsdom itself is 1024 px wide.
window.matchMedia = (media) => Object.assign(new EventTarget(), { media, matches: false, onchange: null, addListener() {}, removeListener() {} })
afterEach(() => {
  cleanup()
  clearDraft()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
