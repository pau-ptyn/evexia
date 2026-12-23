import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useProfile, useSaveProfile } from '../api/queries'
import type { Profile } from '../api/types'
import { Figure, PaintButton, PaintPanel } from '../art'
import { BodyFields, PersonFields } from '../components/BodyFields'
import { ExerciseFields } from '../components/ExerciseFields'
import { Form } from '../components/Form'
import { HealthFields } from '../components/HealthFields'
import { NotReady } from '../components/Problem'
import { Outside } from '../components/Shell'
import { Title } from '../components/Title'
import { BODY_FIELDS, bodyAnswers, bodyErrors, EXERCISE_FIELDS, exerciseErrors, HEALTH_FIELDS, healthAnswers, healthErrors, NO_ANSWERS, NO_BODY, NO_EXERCISE, personAnswers, personErrors, type ExerciseAnswers } from '../lib/answers'
import { serverErrors } from '../lib/formErrors'
import { asksForExercise, asksForWeight, NOT_ASKED, WARNING } from '../lib/health'
import { targetText } from '../lib/numbers'

type Step = 'health' | 'body' | 'exercise'
const POSE = { health: 'stretch', body: 'squat', exercise: 'push' } as const

/** Answers stay in memory only. The step is in the address, so the phone's back button works. */
export function Setup() {
  const [health, setHealth] = useState(NO_ANSWERS)
  const [body, setBody] = useState(NO_BODY)
  const [exercise, setExercise] = useState(NO_EXERCISE)
  const [search, setSearch] = useSearchParams()
  const navigate = useNavigate()
  const save = useSaveProfile()

  const answers = healthAnswers(health)
  const healthDone = !Object.keys(healthErrors(health)).length
  const weight = asksForWeight(answers)
  const checkBody = () => (weight ? bodyErrors(body) : personErrors(body))
  const steps: Step[] = healthDone && !asksForExercise(answers) ? ['health', 'body'] : ['health', 'body', 'exercise']
  const asked = Math.min(Number(search.get('step') ?? 1), steps.length)
  // After a reload the answers are gone, so start with the first step that is not complete.
  const last = !healthDone ? 1 : asked === 3 && Object.keys(checkBody()).length ? 2 : asked
  const step = steps[Math.max(1, Math.min(asked, last)) - 1]
  const go = (n: number) => {
    save.reset()
    setSearch({ step: String(n) })
    window.scrollTo(0, 0)
  }

  const send = () => {
    const profile: Profile = {
      ...NOT_ASKED,
      ...answers,
      ...(weight ? bodyAnswers(body) : personAnswers(body)),
      ...(asksForExercise(answers) ? (exercise as ExerciseAnswers) : {}),
    }
    save.mutate(profile, {
      onSuccess: () => navigate('/ready', { replace: true }),
      onError: (e) => {
        // A problem with the goal belongs to the step before.
        if (step === 'exercise' && Object.keys(serverErrors(e, BODY_FIELDS).errors).length) setSearch({ step: '2' })
      },
    })
  }
  const isLast = step === steps[steps.length - 1]
  const form = { busy: save.isPending, button: isLast ? 'Finish' : 'Next' }
  const note = `Step ${steps.indexOf(step) + 1} of ${steps.length}`

  return (
    <Outside art={<Figure key={step} pose={POSE[step]} size={300} />}>
      {step === 'health' && (
        <>
          <Title note={note}>First, your health</Title>
          <details className="reading"><summary>Who Evexia is for</summary>{WARNING.map((t) => <p key={t}>{t}</p>)}</details>
          <Form {...form} fields={HEALTH_FIELDS} check={() => healthErrors(health)} onSend={() => go(2)} error={null}>
            {(errors) => <HealthFields value={health} onChange={setHealth} errors={errors} />}
          </Form>
        </>
      )}
      {step === 'body' && (
        <>
          <Title note={note}>{weight ? 'Your body and goal' : 'About you'}</Title>
          {!weight && <PaintPanel className="note"><p>We will not ask for your weight or set a target, because of your health answers.</p></PaintPanel>}
          <Form {...form} fields={BODY_FIELDS} check={checkBody} onSend={() => (isLast ? send() : go(3))} error={save.error} more={<PaintButton variant="quiet" onClick={() => go(1)}>Back</PaintButton>}>
            {(errors) => (weight ? <BodyFields value={body} onChange={setBody} errors={errors} /> : <PersonFields value={body} onChange={setBody} errors={errors} />)}
          </Form>
        </>
      )}
      {step === 'exercise' && (
        <>
          <Title note={note}>Your exercise</Title>
          <Form {...form} fields={EXERCISE_FIELDS} check={() => exerciseErrors(exercise)} onSend={send} error={save.error} more={<PaintButton variant="quiet" onClick={() => go(2)}>Back</PaintButton>}>
            {(errors) => <ExerciseFields value={exercise} onChange={setExercise} errors={errors} />}
          </Form>
        </>
      )}
    </Outside>
  )
}

/** What the answers lead to, before the first day starts. */
export function Ready() {
  const page = useProfile()
  const navigate = useNavigate()
  if (!page.data) return <NotReady of={[page]} />
  const { access, target, message } = page.data
  return (
    <Outside art={<Figure pose="press" size={300} />}>
      <Title>{target ? 'Your daily target' : 'You are all set'}</Title>
      {access.calories && target && (
        <>
          <p className="big-number">{targetText(target)}</p>
          <p>{target.reason}</p>
          {access.protein && target.protein_g && <p>Protein: about {target.protein_g} g a day.</p>}
        </>
      )}
      {message && <PaintPanel tone="check" className="note"><p>{message}</p></PaintPanel>}
      <ul className="facts">
        {access.food_log && <li>You can add food with a photo or by typing.</li>}
        {access.plan && <li>Your exercise week is ready in the calendar.</li>}
        {access.weight && <li>Weigh yourself 4 or more days a week, so we can adjust the target.</li>}
        <li>You can change your answers at any time in Settings.</li>
      </ul>
      <div className="form-buttons"><PaintButton onClick={() => navigate('/', { replace: true })}>Go to today</PaintButton></div>
    </Outside>
  )
}
