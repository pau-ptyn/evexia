import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { useDays, useMe, useProfile } from '../api/queries'
import { LoadingScreen } from '../art'
import { addDays, today, weekOf } from '../lib/dates'
import { useSlow } from './hooks'

/** How long the loading screen stays when the app opens, from its first paint. */
export const OPENING_MS = 2000
/** The finished jumper is seen whole for this long. */
export const WHOLE_MS = 300
/** When no frames are drawn, such as in the background, the stitching never ends. Then this lets go. */
export const LIMIT_MS = 6000

/** The first screen gets at most this long to appear behind the finished jumper. */
export const COVER_MS = 400

/** Resolves when the first screen is painted, with its pictures: a redirect draws nothing at first, which would show as a flash. */
async function firstScreenPainted() {
  const frame = () => new Promise((done) => requestAnimationFrame(done))
  await frame()
  await Promise.all([...document.images].map((image) => image.decode?.().catch(() => {})))
  await frame()
  await frame()
}

/** Loads what the first screen needs, so no second loading screen follows. An error counts as loaded: the screen itself shows it. */
function useFirstScreen() {
  const me = useMe()
  const signedIn = Boolean(me.data?.has_profile || me.data?.is_demo)
  const profile = useProfile(signedIn)
  const plan = signedIn && (profile.data?.access.plan ?? false)
  const date = today()
  const near = useDays([addDays(date, -1), date, addDays(date, 1)], plan)
  const week = useDays(weekOf(date), plan)
  return !(me.isPending || (signedIn && profile.isPending) || (plan && (near.isPending || week.isPending)))
}

/** The loading screen of a fresh start. It shows once, until the time is over, the jumper is finished and everything is here. */
export function Opening({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  const loaded = useFirstScreen()
  const slow = useSlow(!loaded)
  const [rested, setRested] = useState(false)
  const [whole, setWhole] = useState(false)
  const [open, setOpen] = useState(false)
  const [covered, setCovered] = useState(true)
  const timers = useRef<number[]>([])
  const after = (ms: number, act: () => void) => void timers.current.push(window.setTimeout(act, ms))
  const letGo = useEffectEvent(() => {
    setRested(true)
    setWhole(true)
  })

  useEffect(() => {
    const limit = setTimeout(letGo, LIMIT_MS)
    const all = timers
    return () => [limit, ...all.current].forEach(clearTimeout)
  }, [])

  if (!open && loaded && rested && whole) setOpen(true)

  // A request that just failed is not sent again by the first screen, so its message shows at once. Later screens do try again.
  useEffect(() => {
    const defaults = client.getDefaultOptions()
    client.setDefaultOptions({ ...defaults, queries: { ...defaults.queries, retryOnMount: open } })
  }, [client, open])

  useEffect(() => {
    if (!open) return
    const show = () => setCovered(false)
    const limit = setTimeout(show, COVER_MS)
    void firstScreenPainted().then(show)
    return () => clearTimeout(limit)
  }, [open])

  return (
    <>
      {covered && <LoadingScreen className="opening" slow={slow} opening={{ onPaint: () => after(OPENING_MS, () => setRested(true)), onSewn: () => after(WHOLE_MS, () => setWhole(true)) }} />}
      {open && children}
    </>
  )
}
