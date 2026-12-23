import { useCallback, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useDays, useMe, useProfile, useSaveProfile } from '../api/queries'
import { Figure, Frieze, PaintButton, PaintPanel } from '../art'
import { Choices } from '../components/Choices'
import { FROM_BEFORE } from '../components/hooks'
import { ErrorNote, NotReady, Waiting } from '../components/Problem'
import { Outside } from '../components/Shell'
import { Title } from '../components/Title'
import { BODY_FIELDS, EXERCISE_FIELDS, HEALTH_FIELDS } from '../lib/answers'
import { serverErrors } from '../lib/formErrors'
import { clearStart, editStart, firstMissing, profileFrom, stepsFor, useStart } from '../lib/start'
import { addDays, today } from '../lib/dates'
import { friezeDay } from '../lib/days'
import { targetText } from '../lib/numbers'

/** The choices of a guest. Nothing is sent. */
export function Start() {
  const navigate = useNavigate()
  return <Choices onDone={() => navigate('/start/terms', FROM_BEFORE)} />
}

/** Which step an error from the server belongs to. */
function stepOf(error: unknown): number | null {
  const has = (fields: readonly string[]) => Object.keys(serverErrors(error, fields).errors).length > 0
  return has(BODY_FIELDS) ? 3 : has(HEALTH_FIELDS) ? 2 : has(EXERCISE_FIELDS) ? 4 : null
}

/** For someone who is signed in without a profile: right after sign up, or later on another phone. */
export function Setup() {
  const start = useStart()
  const me = useMe()
  const [, setSearch] = useSearchParams()
  const { mutate, reset, error, isPending } = useSaveProfile()
  const ready = start.finished && !firstMissing(start)

  const send = useCallback(() => {
    mutate(profileFrom(start), {
      onError: (e) => {
        const step = stepOf(e)
        if (!step) return
        setSearch({ step: String(Math.min(step, stepsFor(start).length)) }, { replace: true })
        editStart({ finished: false })
      },
    })
  }, [mutate, setSearch, start])

  useEffect(() => {
    if (!ready || error) return
    const soon = setTimeout(send) // after the page has settled, so it is sent once
    return () => clearTimeout(soon)
  }, [ready, error, send])

  if (!ready) {
    return <Choices user={me.data ?? undefined} error={error} onMove={reset} onDone={() => { reset(); editStart({ finished: true }) }} />
  }
  if (!error || isPending) return <Waiting message="Making your plan" />
  return (
    <Outside art={<Figure pose="rest" size={300} />}>
      <Title>Your plan is not saved yet</Title>
      <p>Your account is ready, and your answers are still on this device.</p>
      <ErrorNote error={error} />
      <div className="form-buttons">
        <PaintButton onClick={send}>Try again</PaintButton>
        <PaintButton variant="quiet" onClick={() => { reset(); editStart({ finished: false }) }}>See my answers</PaintButton>
      </div>
    </Outside>
  )
}

/** What the answers lead to, before the first day starts. */
export function Ready() {
  const page = useProfile()
  const navigate = useNavigate()
  const now = today()
  const plan = page.data?.access.plan ?? false
  const week = useDays(Array.from({ length: 7 }, (_, i) => addDays(now, i)), plan)
  useEffect(() => clearStart(), []) // saved in the account now
  if (!page.data) return <NotReady of={[page]} />
  const { access, target, message } = page.data
  return (
    <Outside art={<Figure pose="lunge" size={300} />}>
      <Title>{target || access.plan ? 'Your plan' : 'Your account is ready'}</Title>
      {plan ? (
        !week.error && <div className="first-week">{week.days.length === 7 && <Frieze variant="week" label="Your first 7 days" days={week.days.map((d) => friezeDay(d, now))} />}</div>
      ) : (
        <div className="ready-figure"><Figure pose="rest" size={170} /></div>
      )}
      {access.calories && target && (
        <>
          <h2>Your daily target</h2>
          <p className="big-number">{targetText(target)}</p>
          <p>{target.reason}</p>
          {access.protein && target.protein_g && <p>Protein: about {target.protein_g} g a day.</p>}
        </>
      )}
      {message && <PaintPanel tone="check" className="note"><p>{message}</p></PaintPanel>}
      <ul className="facts">
        {access.food_log && <li>You can add food with a photo or by typing.</li>}
        {access.plan && <li>Your exercise week is ready in the calendar.</li>}
        {access.calories && <li>Weigh yourself 4 or more days a week, so we can adjust the target.</li>}
        {access.weight && !access.calories && <li>You can still add your weight on the Progress page.</li>}
        <li>You can change your answers at any time in Settings.</li>
      </ul>
      <div className="form-buttons"><PaintButton onClick={() => navigate('/', { replace: true })}>Go to Today</PaintButton></div>
    </Outside>
  )
}
