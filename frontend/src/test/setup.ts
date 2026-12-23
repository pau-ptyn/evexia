import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import { clearDraft } from '../lib/draft'

window.scrollTo = () => {}
afterEach(() => {
  cleanup()
  clearDraft()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
