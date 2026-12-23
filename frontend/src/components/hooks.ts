import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router'

/** Give this to a page that is opened from the one before it, so its Back button can really go back. */
export const FROM_BEFORE = { state: { fromBefore: true } }

/** Goes back in the history, or to `before` when the person did not come from there. The phone's back button then never leads forward again. */
export function useBack(before: string) {
  const navigate = useNavigate()
  const { state } = useLocation()
  return () => (state?.fromBefore ? navigate(-1) : navigate(before, { replace: true }))
}

const SLOW_AFTER = 4000

/** True once `waiting` has lasted long enough that the free server is probably starting. */
export function useSlow(waiting: boolean) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER)
    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [waiting])
  return slow
}

export function useDelayed<T>(value: T, ms: number) {
  const [late, setLate] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setLate(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return late
}

const listen = (event: 'online' | 'offline', tell: () => void) => window.addEventListener(event, tell)
export const useOnline = () =>
  useSyncExternalStore(
    (tell) => {
      listen('online', tell)
      listen('offline', tell)
      return () => {
        window.removeEventListener('online', tell)
        window.removeEventListener('offline', tell)
      }
    },
    () => navigator.onLine,
  )

const WIDE = '(min-width: 900px)'
export const useWide = () =>
  useSyncExternalStore(
    (tell) => {
      const query = window.matchMedia?.(WIDE)
      query?.addEventListener('change', tell)
      return () => query?.removeEventListener('change', tell)
    },
    () => window.matchMedia?.(WIDE).matches ?? false,
  )

/** For when the button that had the focus goes away. Without this, the next Tab would start at the top of the page. */
export const focusTitle = () => document.querySelector('h1')?.focus()

/** Moves focus to the first wrong field each time `errors` changes. Put the ref on the form. */
export function useFocusFirstError(errors: object | null | undefined) {
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (errors) form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"] input')?.focus()
  }, [errors])
  return form
}
