import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import type { User } from '../api/types'
import { Figure, PaintButton, PaintPanel } from '../art'
import { BODY_FIELDS, EXERCISE_FIELDS, HEALTH_FIELDS, isUnder18 } from '../lib/answers'
import { WARNING } from '../lib/health'
import { clearStart, editStart, firstMissing, forgetWeight, stepErrors, stepsFor, useStart, wantsWeight, type Step } from '../lib/start'
import { YourData } from '../screens/settings/AccountSettings'
import { BirthDate } from './BirthDate'
import { BodyFields } from './BodyFields'
import { ExerciseFields } from './ExerciseFields'
import { Choice, Form, Question } from './Form'
import { HealthFields } from './HealthFields'
import { Outside } from './Shell'
import { FROM_BEFORE, useBack } from './hooks'
import { Title } from './Title'

const POSE = { goal: 'lunge', health: 'stretch', body: 'squat', exercise: 'push' } as const
const FIELDS: Record<Step, readonly string[]> = { goal: ['goal'], health: HEALTH_FIELDS, body: BODY_FIELDS, exercise: EXERCISE_FIELDS }

interface ChoicesProps {
  /** Set when the person already has an account. */
  user?: User
  onDone: () => void
  /** What the server said about these answers. */
  error?: unknown
  /** The person moves on, so that error is old. */
  onMove?: () => void
}

/** One topic on each screen. The step is in the address, so the phone's back button works. */
export function Choices({ user, onDone, error = null, onMove }: ChoicesProps) {
  const start = useStart()
  const [search, setSearch] = useSearchParams()
  const [stopped, setStopped] = useState(false)
  const steps = stepsFor(start)
  const missing = firstMissing(start)
  const number = Math.max(1, Math.min(Number(search.get('step')) || 1, missing ?? steps.length, steps.length))
  const goBack = useBack(number > 1 ? `?step=${number - 1}` : '/welcome')

  if (stopped) return <OnlyAdults user={user} />

  const step = steps[number - 1]
  const isLast = number === steps.length

  const go = (n: number) => {
    onMove?.()
    setSearch({ step: String(n) }, FROM_BEFORE)
    window.scrollTo(0, 0)
  }
  const back = () => {
    onMove?.()
    goBack()
    window.scrollTo(0, 0)
  }
  const check = () => {
    if (step === 'body' && isUnder18(start.body.birth_date)) {
      setStopped(true)
      clearStart()
      return { birth_date: 'Evexia is only for adults 18 and older.' }
    }
    return stepErrors(start, step)
  }
  const next = () => {
    if (step === 'health') forgetWeight()
    if (isLast && !missing) onDone()
    else go(missing ? Math.min(missing, number + 1) : number + 1)
  }
  const form = {
    fields: FIELDS[step], check, onSend: next, error, busy: false, button: isLast && user ? 'Finish' : 'Next',
    more: (number > 1 || !user) && <PaintButton variant="quiet" onClick={back}>Back</PaintButton>,
  }
  const note = `Step ${number} of ${steps.length}`
  const weight = wantsWeight(start)
  const choose = (goal: 'gain' | 'lose') => ({ name: 'goal', checked: start.body.goal === goal, onChange: () => editStart({ body: { ...start.body, goal, goal_kg: '' } }) })

  return (
    <Outside art={<Figure key={step} pose={POSE[step]} size={300} />}>
      {step === 'goal' && (
        <>
          <Title note={note}>Your goal</Title>
          <Form key={step} {...form}>
            {(errors) => (
              <div className="goal-choices">
                <Question legend="What is your goal?" error={errors.goal}>
                  <Choice {...choose('gain')} label="Gain weight" help="Eat a little more and get stronger" drawing={<span className="goal-figure"><Figure pose="press" narrow size={116} /></span>} />
                  <Choice {...choose('lose')} label="Lose weight" help="Eat a little less, at a slow pace" drawing={<span className="goal-figure"><Figure pose="walk" narrow size={116} /></span>} />
                </Question>
              </div>
            )}
          </Form>
        </>
      )}
      {step === 'health' && (
        <>
          <Title note={note}>Your health</Title>
          {!user && <p>Your answers stay on this device until you make an account.</p>}
          <details className="reading"><summary>Who Evexia is for</summary>{WARNING.map((t) => <p key={t}>{t}</p>)}</details>
          <Form key={step} {...form}>{(errors) => <HealthFields sex={start.body.sex} value={start.health} onChange={(health, sex) => editStart({ health, body: { ...start.body, sex } })} errors={errors} />}</Form>
        </>
      )}
      {step === 'body' && (
        <>
          <Title note={note}>{weight ? 'Your body and goal' : 'About you'}</Title>
          {!weight && <PaintPanel className="note"><p>We will not ask for your weight or set a target, because of your health answers.</p></PaintPanel>}
          <Form key={step} {...form}>
            {(errors) =>
              weight ? (
                <BodyFields value={start.body} onChange={(body) => editStart({ body })} errors={errors} goalLine={
                  <p>Your goal: <b>{start.body.goal === 'gain' ? 'gain weight' : 'lose weight'}</b>. <PaintButton variant="quiet" aria-label="Change my goal" onClick={() => go(1)}>Change</PaintButton></p>
                } />
              ) : (
                <BirthDate value={start.body.birth_date} error={errors.birth_date} onChange={(birth_date) => editStart({ body: { ...start.body, birth_date } })} />
              )
            }
          </Form>
        </>
      )}
      {step === 'exercise' && (
        <>
          <Title note={note}>Your exercise</Title>
          <Form key={step} {...form}>{(errors) => <ExerciseFields value={start.exercise} onChange={(exercise) => editStart({ exercise })} errors={errors} />}</Form>
        </>
      )}
    </Outside>
  )
}

function OnlyAdults({ user }: { user?: User }) {
  const navigate = useNavigate()
  return (
    <Outside art={<Figure pose="rest" size={300} />}>
      <Title>Evexia is only for adults</Title>
      <p>Thank you for your interest. The numbers here are made for people 18 and older. Before that age the body is still growing and needs other advice.</p>
      <p>If you have questions about food, weight or exercise, please talk to a parent, a school nurse or a doctor.</p>
      <p className="soft">We did not keep your answers. If the date was a mistake, please start again.</p>
      {user ? <YourData user={user} /> : <div className="form-buttons"><PaintButton onClick={() => navigate('/welcome')}>Go to the start page</PaintButton></div>}
    </Outside>
  )
}
