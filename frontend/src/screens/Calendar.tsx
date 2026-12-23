import { useState } from 'react'
import { useDays, useMonth, useProfile } from '../api/queries'
import type { Day } from '../api/types'
import { DayMark, Flower, Frieze, NavIcon, PaintPanel, PaintPatch, Sea, STATE_WORDS } from '../art'
import { NotReady } from '../components/Problem'
import { SettingsLink } from '../components/Shell'
import { Title } from '../components/Title'
import { Workout } from '../components/Workout'
import { addMonths, DAY_NAMES, longDate, mondayOf, monthOf, monthTitle, today, weekday, weekOf, weekTitle } from '../lib/dates'
import { friezeDay, stateText, titleWithTime } from '../lib/days'

/** Later days only show the usual pattern, so there is nothing to open. */
const canOpen = (d: Day) => d.state !== null && d.state !== 'expected'

const noPlan = (date: string): Day => ({ date, state: null, title: '', minutes: 0, pose: null, items: [] })

export function Calendar() {
  const now = today()
  const [chosen, setChosen] = useState(now)
  const [month, setMonth] = useState(monthOf(now))
  const profile = useProfile()
  const plan = profile.data?.access.plan ?? false
  const week = useDays(weekOf(chosen), plan)
  const days = useMonth(month, plan)

  if (!profile.data) return <NotReady of={[profile]} />
  if (!plan) {
    return (
      <div className="page">
        <Title tools={<SettingsLink />}>Calendar</Title>
        <PaintPanel className="note inset">
          <p>There is no exercise plan for you right now.</p>
          {profile.data.message && <p>{profile.data.message}</p>}
        </PaintPanel>
      </div>
    )
  }
  if (!week.days.length) return <NotReady of={[week]} />
  // A week can reach into a month that is still loading. Its days stay empty for a moment.
  const shown = weekOf(chosen).map((date) => week.days.find((d) => d.date === date) ?? noPlan(date))
  const day = shown[weekday(chosen)]
  const choose = (d: Day) => canOpen(d) && setChosen(d.date)

  return (
    <div className="page">
      <Title tools={<SettingsLink />}>{weekTitle(mondayOf(chosen))}</Title>
      <Frieze variant="week" label={`Week of ${weekTitle(mondayOf(chosen))}`} days={shown.map((d) => friezeDay(d, now))} selected={weekday(chosen)} onSelectDay={(i) => choose(shown[i])} />
      <div className="calendar-columns">
        <section className="month" aria-label="Month">
          <div className="month-top">
            <h2 aria-live="polite">{monthTitle(month)}</h2>
            <button type="button" className="icon-button" aria-label="Month before" onClick={() => setMonth(addMonths(month, -1))}><NavIcon name="back" size={26} /></button>
            <button type="button" className="icon-button is-next" aria-label="Month after" onClick={() => setMonth(addMonths(month, 1))}><NavIcon name="back" size={26} /></button>
          </div>
          {days.data ? <MonthGrid days={days.data} now={now} chosen={chosen} onChoose={choose} /> : days.error ? <p role="alert">This month did not load. {days.error.message}</p> : <p role="status" className="month-wait soft">Loading this month</p>}
          <ul className="marks" aria-label="What the marks mean">
            {(['done', 'missed', 'rest', 'upcoming', 'expected'] as const).map((state) => (
              <li key={state}><DayMark state={state} label={null} />{STATE_WORDS[state]}</li>
            ))}
          </ul>
        </section>
        <Sea cloth="linen" className="page-sea day-sea">
          <Flower className="day-flower" />
          <Workout key={chosen} day={day} week={shown} dated />
        </Sea>
      </div>
    </div>
  )
}

function MonthGrid({ days, now, chosen, onChoose }: { days: Day[]; now: string; chosen: string; onChoose: (d: Day) => void }) {
  const cells: (Day | null)[] = [...Array<null>(weekday(days[0].date)).fill(null), ...days]
  while (cells.length % 7) cells.push(null)
  const rows = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7))
  return (
    <table className="grid">
      <thead>
        <tr>{DAY_NAMES.map((d) => <th key={d} scope="col">{d}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((row, r) => (
          <tr key={r}>
            {row.map((d, c) => <td key={c}>{d && <Cell day={d} chosen={d.date === chosen} onChoose={onChoose} now={now} />}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Cell({ day, now, chosen, onChoose }: { day: Day; now: string; chosen: boolean; onChoose: (d: Day) => void }) {
  const isToday = day.date === now
  const number = Number(day.date.slice(8))
  const inside = (
    <>
      {isToday && <PaintPatch tone="day" seed={64} />}
      <span className="cell-number">{number}</span>
      {day.state ? <DayMark state={day.state} future={day.date > now} seed={number + 3} label={null} /> : <span className="cell-empty" />}
    </>
  )
  const label = `${longDate(day.date)}${isToday ? ', today' : ''}, ${day.state === 'rest' || !day.state ? stateText(day) : `${titleWithTime(day)}, ${stateText(day)}`}`
  if (!canOpen(day)) return <div className="cell"><span aria-hidden="true">{inside}</span><span className="visually-hidden">{label}</span></div>
  return (
    <button type="button" className={`cell ${isToday ? 'is-today' : ''}`} aria-label={label} aria-pressed={chosen} aria-current={isToday ? 'date' : undefined} onClick={() => onChoose(day)}>
      {inside}
    </button>
  )
}
