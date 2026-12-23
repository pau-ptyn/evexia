import { useRef, useState } from 'react'
import type { Day } from '../api/types'
import { useMarkDone, useMoveDay, useProfile, useSaveProfile } from '../api/queries'
import { Figure, PaintButton } from '../art'
import { today, longDate, shortDay, weekOf } from '../lib/dates'
import { amountText, stateText, titleWithTime } from '../lib/days'
import { useWide } from './hooks'
import { ErrorNote } from './Problem'

interface WorkoutProps {
  day: Day
  /** The other days, to find rest days to move to. */
  week: Day[]
  /** Name the date in the heading. */
  dated?: boolean
}

/** One day of the plan, with everything that can be done to it. Works on every cloth. */
export function Workout(props: WorkoutProps) {
  const box = useRef<HTMLDivElement>(null)
  const [movedTo, setMovedTo] = useState('')
  // The day is a rest day now, and the button that was pressed is gone.
  const onMoved = (date: string) => {
    setMovedTo(date)
    box.current?.querySelector('h2')?.focus()
  }
  return (
    <div ref={box}>
      <DayPlan {...props} onMoved={onMoved} />
      <p role="status" className="moved">{movedTo && props.day.state === 'rest' ? `Moved to ${longDate(movedTo)}` : ''}</p>
    </div>
  )
}

function DayPlan({ day, week, dated, onMoved }: WorkoutProps & { onMoved: (date: string) => void }) {
  const now = today()
  const wide = useWide()
  const [open, setOpen] = useState(false)
  // On phones Today keeps the exercises folded, so the food photo stays in the first view.
  const folds = !dated && !wide
  const isToday = day.date === now
  const heading = dated ? longDate(day.date) : titleWithTime(day)
  if (day.state === null) {
    return (
      <section className="workout">
        <h2>{dated ? heading : 'No plan today'}</h2>
        <p className="soft">There is no exercise plan for this day.</p>
      </section>
    )
  }
  if (day.state === 'rest') {
    return (
      <section className="workout">
        <h2 tabIndex={-1}>{dated ? heading : 'Rest day'}</h2>
        <p className="soft">{isToday ? 'Nothing to do today. Rest is part of the plan.' : 'Rest day'}</p>
      </section>
    )
  }
  if (day.state === 'expected') {
    return (
      <section className="workout">
        <h2>{heading}</h2>
        {dated && <p className="soft">{titleWithTime(day)}</p>}
        {isToday ? <MissingWeek /> : <p className="soft">This is the usual plan. The exercises come at the start of that week.</p>}
      </section>
    )
  }
  return (
    <section className="workout">
      <h2 tabIndex={-1}>{heading}</h2>
      {dated && <p className="soft">{titleWithTime(day)}{isToday ? '' : `, ${stateText(day)}`}</p>}
      <div className="workout-body">
        {folds ? (
          <button type="button" className="fold" aria-expanded={open} onClick={() => setOpen(!open)}>{day.items.length === 1 ? '1 exercise' : `${day.items.length} exercises`}</button>
        ) : (
          <Exercises day={day} />
        )}
        {isToday && <MarkDone day={day} main={dated} />}
      </div>
      {(open || !folds) && <>
      {folds && <Exercises day={day} />}
      <div className="workout-more">
      <details className="how">
        <summary>How to do these</summary>
        <ol>
          {day.items.map((item, i) => (
            <li key={i}>
              <span className="how-figure"><Figure pose={item.pose} exercise={item.exercise} narrow size={72} mode={dated ? 'painted' : 'outline'} /></span>
              <div>
                <h3>{item.name}</h3>
                {item.steps.map((step) => <p key={step}>{step}</p>)}
              </div>
            </li>
          ))}
        </ol>
      </details>
      {(day.state === 'today' || day.state === 'upcoming') && <MoveDay key={day.date} day={day} week={week} onMoved={onMoved} />}
      </div>
      </>}
    </section>
  )
}

function Exercises({ day }: { day: Day }) {
  return (
    <ul className="exercises">
      {day.items.map((item, i) => (
        <li key={i}>
          <span>{item.name}</span>
          <b>{amountText(item)}</b>
        </li>
      ))}
    </ul>
  )
}

function MarkDone({ day, main }: { day: Day; /** The main button of the page, as in the calendar. */ main?: boolean }) {
  const mark = useMarkDone(day.date)
  const done = day.state === 'done'
  return (
    <div className="mark-done">
      <p role="status" className="done-word">{done ? 'Done for today' : ''}</p>
      <PaintButton variant={done ? 'quiet' : main ? 'main' : 'outline'} busy={mark.isPending} busyLabel="Saving" onClick={() => mark.mutate(!done)}>
        {done ? 'Undo' : 'Mark as done'}
      </PaintButton>
      <ErrorNote error={mark.error} />
    </div>
  )
}

function MoveDay({ day, week, onMoved }: { day: Day; week: Day[]; onMoved: (date: string) => void }) {
  const [open, setOpen] = useState(false)
  const move = useMoveDay(day.date)
  const now = today()
  const sameWeek = weekOf(day.date)
  const free = week.filter((d) => d.state === 'rest' && d.date >= now && sameWeek.includes(d.date))
  if (!free.length) return null
  return (
    <div className="move">
      <PaintButton variant="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>Move to another day</PaintButton>
      {open && (
        <div role="group" aria-label="Choose a rest day" className="move-days">
          {free.map((d) => (
            <PaintButton key={d.date} variant="outline" busy={move.isPending} onClick={() => move.mutateAsync(d.date).then(() => onMoved(d.date), () => {})}>
              {shortDay(d.date)} {Number(d.date.slice(8))}
            </PaintButton>
          ))}
        </div>
      )}
      <ErrorNote error={move.error} />
    </div>
  )
}

/** The weekly job did not make this week. Saving the same answers again makes the days that are left. */
function MissingWeek() {
  const profile = useProfile().data?.profile
  const save = useSaveProfile()
  return (
    <>
      <p className="soft">This week's plan is not made yet.</p>
      {profile && (
        <div className="form-buttons">
          <PaintButton variant="outline" busy={save.isPending} onClick={() => save.mutate(profile)}>Make my week</PaintButton>
        </div>
      )}
      <ErrorNote error={save.error} />
    </>
  )
}
