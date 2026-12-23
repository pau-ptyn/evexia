import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Access, User } from '../api/types'
import { PaintButton } from '../art'
import { StepThread } from '../art/Activity'
import { count } from '../lib/numbers'
import { stepsPlace, useStepStatus, useStepsToday } from '../lib/steps'
import { ErrorNote } from './Problem'
import '../styles/steps.css'

/** Today's real steps. There is no goal, and nothing is shown as a number that was not counted. */
export function StepsToday({ user, access }: { user: User; access: Access }) {
  const shown = access.activity
  const { steps, unsaved, phone, week } = useStepsToday(user, shown)
  const status = useStepStatus()
  if (!shown) return null

  const place = stepsPlace()
  const onPhone = place === 'phone' && !user.is_demo
  const some = steps !== null && steps > 0
  const error = onPhone ? (status.error ?? phone.error ?? week.error) : week.error
  const waiting = week.isPending || (onPhone && (status.isPending || phone.isPending))
  const retry = () => [week, ...(onPhone ? [status, phone] : [])].forEach((q) => q.error && void q.refetch())

  let text: ReactNode
  if (user.is_demo) text = !some && !week.error && 'The sample account has no steps. Your own account can count them.'
  else if (place === 'website') text = some ? 'Saved from your phone.' : 'The website cannot count steps. The Evexia Android app can.'
  else if (place === 'old_app') text = 'Update the Evexia app to count steps.'
  else if (status.data && !status.data.supported) text = 'This phone has no step sensor.'
  else if (status.data?.refused) text = <>Android does not let Evexia count steps. <Link to="/settings/steps">How to allow it</Link></>
  else if (status.data && !status.data.on) text = <>Step counting is off. <Link to="/settings/steps">Turn it on</Link></>
  else if (status.data && !some && !error) text = 'No steps counted yet today. Keep your phone with you.'

  return (
    <section className="steps" aria-labelledby="steps-today">
      <div className="art-meter-row">
        <h2 id="steps-today">Steps today</h2>
        {some && <b>{count(steps)}</b>}
      </div>
      {some && <StepThread steps={steps} />}
      {waiting && !some && !error ? <p role="status" className="soft">Reading your steps</p> : text && <p className="soft">{text}</p>}
      {unsaved && !user.terms_ok ? (
        <p className="soft">Not saved to your account yet. <Link to="/settings/steps">Read the new terms</Link></p>
      ) : unsaved ? (
        <p role="status" className="soft">Not saved to your account yet. Evexia will try again.</p>
      ) : error && some ? (
        <p role="status" className="soft">Evexia could not check everything. This number may be old.</p>
      ) : error ? (
        <>
          <ErrorNote error={error} />
          <PaintButton variant="quiet" onClick={retry}>Try again</PaintButton>
        </>
      ) : null}
    </section>
  )
}
