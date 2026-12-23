import { useRef, useState } from 'react'
import { Link } from 'react-router'
import type { Access, User } from '../api/types'
import { PaintButton } from '../art'
import { checkText, isHold, timeText, useActivityWeek, useDeleteCheck, type Check } from '../lib/checks'
import { mondayOf, today } from '../lib/dates'
import { ErrorNote } from './Problem'
import '../styles/check.css'

const CLOCK = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' })

/** The way to the camera check, and what it counted today. */
export function ChecksToday({ user, access }: { user: User; access: Access }) {
  const date = today()
  const week = useActivityWeek(mondayOf(date), access.activity)
  const link = useRef<HTMLAnchorElement>(null)
  const [removed, setRemoved] = useState(false)
  if (!access.activity) return null
  const checks = week.data?.find((d) => d.date === date)?.checks ?? []
  const onRemoved = () => {
    setRemoved(true)
    link.current?.focus() // the button that had the focus is gone
  }
  return (
    <section className="checks-today" aria-label="Exercise check">
      <Link ref={link} to="/check-exercise" className="checks-link">Check an exercise with the camera</Link>
      {checks.length > 0 && <ul>{checks.map((check) => <Row key={check.id} check={check} fixed={user.is_demo} onAsk={() => setRemoved(false)} onRemoved={onRemoved} />)}</ul>}
      {/* Always there and empty again before the next one, so that screen readers say it each time. */}
      <p role="status" className="soft">{removed ? 'Removed' : ''}</p>
      {/* The steps below ask for the same week and have the button to try again. */}
      {week.error && !week.data && <p className="soft">Your saved checks did not load.</p>}
    </section>
  )
}

interface RowProps {
  check: Check
  /** The sample account cannot remove anything. */
  fixed: boolean
  onAsk: () => void
  onRemoved: () => void
}

function Row({ check, fixed, onAsk, onRemoved }: RowProps) {
  const [asking, setAsking] = useState(false)
  const [kept, setKept] = useState(false)
  const remove = useDeleteCheck()
  const reps = checkText(check)
  const clock = CLOCK.format(new Date(check.at))
  return (
    <li>
      <p><b>{reps}</b> <span className="soft">{!isHold(check.exercise) && `in ${timeText(check.seconds)}, `}{clock}</span></p>
      {!fixed && (asking ? (
        <div role="group" aria-label={`Remove ${reps}, ${clock}?`} className="checks-ask">
          <PaintButton autoFocus variant="outline" busy={remove.isPending} busyLabel="Removing" onClick={() => void remove.mutateAsync(check.id).then(onRemoved, () => {})}>Remove check</PaintButton>
          <PaintButton variant="quiet" onClick={() => { setAsking(false); setKept(true); remove.reset() }}>Keep it</PaintButton>
        </div>
      ) : (
        <PaintButton autoFocus={kept} variant="quiet" aria-label={`Remove ${reps}, ${clock}`} onClick={() => { setAsking(true); onAsk() }}>Remove</PaintButton>
      ))}
      <ErrorNote error={remove.error} />
    </li>
  )
}
