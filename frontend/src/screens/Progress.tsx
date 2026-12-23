import { useState } from 'react'
import { ApiError } from '../api/client'
import { useAddWeighIn, useProfile, useProgress, useWeighIns } from '../api/queries'
import type { Access, ProgressPage, ReportBody } from '../api/types'
import { Figure, PaintButton, PaintField, PaintPanel } from '../art'
import { Form } from '../components/Form'
import { PointsToday } from '../components/PointsToday'
import { ErrorNote, NotReady } from '../components/Problem'
import { SettingsLink } from '../components/Shell'
import { Title } from '../components/Title'
import { WeightChart } from '../components/WeightChart'
import { dayInWords, today, weekTitle } from '../lib/dates'
import { kg, kcalText, readNumber, targetText } from '../lib/numbers'

export function Progress() {
  const profile = useProfile()
  const progress = useProgress()
  if (!profile.data || !progress.data) return <NotReady of={[profile, progress]} />
  const { access, target, message } = profile.data
  const goal = profile.data.profile
  return (
    <div className="page">
      <Title tools={<SettingsLink />}>Progress</Title>
      {message && access.weight && !access.calories && <PaintPanel tone="check" className="note inset"><p>{message}</p></PaintPanel>}
      <div className="columns progress">
        {access.weight && <Weight goal={goal && goal.goal !== 'maintain' ? goal.goal_kg : null} adjusts={access.calories} />}
        {access.plan && <Week week={progress.data.week} />}
        {access.calories && target && (
          <section>
            <h2>Your daily target</h2>
            <p>{targetText(target)} a day.</p>
            <p className="soft">{target.reason}</p>
          </section>
        )}
        <PointsToday access={access} />
        <Reports reports={progress.data.reports} access={access} />
      </div>
    </div>
  )
}

function Weight({ goal, adjusts }: { goal: number | null; /** Weigh-ins change the calorie target. */ adjusts: boolean }) {
  const weighIns = useWeighIns(true)
  return (
    <section className="weight">
      <h2>Weight</h2>
      <AddWeight />
      {weighIns.error && !weighIns.data ? (
        <>
          <ErrorNote error={weighIns.error} />
          <PaintButton variant="quiet" onClick={() => weighIns.refetch()}>Try again</PaintButton>
        </>
      ) : !weighIns.data ? (
        <p role="status" className="soft">Loading your weight</p>
      ) : weighIns.data.items.length < 2 ? (
        <p className="soft">After your second weigh-in, the change over time shows here.{adjusts && ' Four or more a week lets us adjust your target.'}</p>
      ) : (
        <WeightChart data={weighIns.data} goal={goal} />
      )}
    </section>
  )
}

function AddWeight() {
  const [date, setDate] = useState(today())
  const [text, setText] = useState('')
  const [saved, setSaved] = useState(false)
  const add = useAddWeighIn()
  const surprising = add.error instanceof ApiError && add.error.code === 'check_weight'
  const save = (confirmed?: true) => {
    setSaved(false)
    add.mutate({ date, kg: readNumber(text)!, ...(confirmed && { confirmed }) }, {
      onSuccess: () => {
        setText('')
        setSaved(true)
      },
    })
  }
  /** The question was about the old answer. */
  const change = (set: (value: string) => void) => (e: { target: { value: string } }) => {
    if (surprising) add.reset()
    set(e.target.value)
  }
  const check = () => {
    const errors: Record<string, string> = {}
    const n = readNumber(text)
    if (n === null || n <= 20 || n >= 400) errors.kg = 'Enter a weight in kg, such as 58.5.'
    if (!date || date > today()) errors.date = 'Choose today or an earlier date.'
    return errors
  }
  return (
    <Form
      className="weight-form" fields={['kg', 'date']} check={check} error={add.error} busy={add.isPending} button="Save weight"
      onSend={() => save()}
      more={
        <>
          {surprising && <PaintButton variant="quiet" onClick={() => save(true)}>{`Yes, save ${readNumber(text)} kg`}</PaintButton>}
          <span role="status">{saved ? 'Weight saved' : ''}</span>
        </>
      }
    >
      {(errors) => (
        <div className="pair">
          <PaintField label="Weight" unit="kg" inputMode="decimal" autoComplete="off" value={text} error={errors.kg} onChange={change(setText)} />
          <PaintField label="Day" type="date" max={today()} help={dayInWords(date)} value={date} error={errors.date} onChange={change(setDate)} />
        </div>
      )}
    </Form>
  )
}

function Week({ week }: { week: ProgressPage['week'] }) {
  return (
    <section>
      <h2>This week</h2>
      <div className="week-summary">
        <Figure pose={week.done ? 'press' : 'stretch'} mode={week.done ? 'painted' : 'outline'} size={120} />
        <dl>
          <div><dt>Workouts done</dt><dd>{week.done} of {week.planned}</dd></div>
          <div><dt>Walking and cardio</dt><dd>{week.cardio_minutes} min</dd></div>
          <div><dt>Strength</dt><dd>{week.strength_days} of 2 days</dd></div>
        </dl>
      </div>
      <p className="soft">The World Health Organization suggests 150 minutes of cardio a week and strength on 2 days. Build up to it slowly.</p>
    </section>
  )
}

/** The same facts as the Telegram report, and only the parts this person may see. */
function lines(body: ReportBody, access: Access) {
  const all: [string, string][] = []
  if (access.weight && body.average_kg !== undefined) {
    const before = body.change_kg === undefined ? '' : `, ${kg(body.average_kg - body.change_kg)} kg the week before`
    all.push(['Average weight', `${kg(body.average_kg)} kg${before}`])
  }
  if (access.food_log && body.days_logged) {
    if (access.calories && body.average_kcal_low !== undefined && body.average_kcal_high !== undefined) all.push(['Food a day, about', kcalText([body.average_kcal_low, body.average_kcal_high])])
    if (access.protein && body.average_protein !== undefined) all.push(['Protein a day, about', `${body.average_protein} g`])
    all.push(['Days with food added', String(body.days_logged)])
  }
  if (access.plan && body.workouts_planned !== undefined) all.push(['Workouts done', `${body.workouts_done ?? 0} of ${body.workouts_planned}`])
  return all
}

function Reports({ reports, access }: { reports: ProgressPage['reports']; access: Access }) {
  const [all, setAll] = useState(false)
  return (
    <section className="reports">
      <h2>Weekly reports</h2>
      {!reports.length && <p className="soft">Your first report comes early on Monday.</p>}
      {(all ? reports : reports.slice(0, 3)).map((r) => (
        <PaintPanel key={r.monday} className="report">
          <h3>{weekTitle(r.monday)}</h3>
          <dl>{lines(r.body, access).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
          {access.calories && r.body.reason && <p>{r.body.reason}</p>}
        </PaintPanel>
      ))}
      {!all && reports.length > 3 && <PaintButton variant="quiet" onClick={() => setAll(true)}>Show older reports</PaintButton>}
    </section>
  )
}
