import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { User } from '../../api/types'
import { PaintButton, PaintPanel } from '../../art'
import { NoSensor } from '../../art/Activity'
import { NewTermsQuestion } from '../../components/NewTerms'
import { ErrorNote } from '../../components/Problem'
import { stepsPlace, useDeleteSteps, useStepStatus, useTurnSteps } from '../../lib/steps'
import '../../styles/steps.css'

export function StepSettings({ user }: { user: User }) {
  if (user.is_demo) return <p>The sample account cannot count steps. Your own account can.</p>
  return (
    <>
      <Counting user={user} />
      <DeleteSteps />
    </>
  )
}

function Counting({ user }: { user: User }) {
  const place = stepsPlace()
  const status = useStepStatus()
  const { on, off } = useTurnSteps(user.id)
  const [later, setLater] = useState(false)
  const said = useRef<HTMLParagraphElement>(null)
  const terms = useRef<HTMLDivElement>(null)
  const agreed = useRef(user.terms_ok)

  // The question goes away after Agree, and the focus with it.
  useEffect(() => {
    if (user.terms_ok && !agreed.current) said.current?.focus()
    agreed.current = user.terms_ok
  }, [user.terms_ok])

  if (place === 'website') return <p>The website cannot count steps. Open Evexia in the Android app to turn this on.</p>
  if (place === 'old_app') return <p>This app is too old to count steps. Update Evexia, then come back here.</p>
  if (status.error && !status.data) {
    return (
      <>
        <ErrorNote error={status.error} />
        <PaintButton variant="quiet" onClick={() => status.refetch()}>Try again</PaintButton>
      </>
    )
  }
  if (!status.data) return <p role="status">Checking your phone</p>
  if (!status.data.supported) return <><NoSensor /><p>This phone has no step sensor, so Evexia cannot count your steps.</p></>

  const { refused } = status.data
  const counting = status.data.on && !refused
  return (
    <>
      <p ref={said} tabIndex={-1} role="status">Step counting is <b>{counting ? 'on' : 'off'}</b>.</p>
      {refused && (
        <PaintPanel tone="check" className="note" role="group" aria-label="How to allow steps">
          <p><b>Android does not let Evexia count steps.</b></p>
          <ol className="steps-how">
            <li>Open your phone's Settings, then Apps, then Evexia.</li>
            <li>Open Permissions, then Physical activity.</li>
            <li>Choose Allow, come back here and press Turn on.</li>
          </ol>
        </PaintPanel>
      )}
      <ul className="facts">
        <li>Your phone's own step sensor does the counting. Keep the phone with you.</li>
        <li>It goes on while you use other apps or the screen is off. Android shows a notification if you allow it. You can always turn counting off here.</li>
        <li>Your phone keeps the last days. Only the number of steps for each day is saved to your account.</li>
        <li>Steps never change your food or calorie numbers.</li>
      </ul>
      {(counting || user.terms_ok) && (
        <p>{counting ? 'When you turn it off, the steps already counted stay.' : 'When you press Turn on, Android may ask you to allow physical activity and notifications.'}</p>
      )}
      <ErrorNote error={on.error ?? off.error} />
      {counting ? (
        <div className="form-buttons"><PaintButton variant="outline" busy={off.isPending} busyLabel="Turning off" onClick={() => { on.reset(); off.mutate() }}>Turn off</PaintButton></div>
      ) : user.terms_ok && (
        <div className="form-buttons"><PaintButton busy={on.isPending} busyLabel="Turning on" onClick={() => { off.reset(); on.mutate() }}>Turn on</PaintButton></div>
      )}
      {!user.terms_ok && (later ? (
        <>
          <p>{counting ? 'New steps are not saved to your account until you agree to the new terms.' : 'You can turn this on after you agree to the new terms.'}</p>
          <div className="form-buttons"><PaintButton autoFocus variant="outline" onClick={() => { flushSync(() => setLater(false)); terms.current?.focus() }}>Read the new terms</PaintButton></div>
        </>
      ) : <div ref={terms} tabIndex={-1} role="group" aria-label="New terms to read" className="steps-terms"><NewTermsQuestion onLater={() => setLater(true)} /></div>)}
    </>
  )
}

/** Also works on the website, and when the health answers hide steps. */
export function DeleteSteps({ heading: Heading = 'h3' }: { heading?: 'h2' | 'h3' }) {
  const onPhone = stepsPlace() === 'phone'
  const [asking, setAsking] = useState(false)
  const [kept, setKept] = useState(false)
  const remove = useDeleteSteps()
  const done = remove.isSuccess && !asking
  return (
    <div className="steps-delete">
      <Heading>Delete my steps</Heading>
      {asking ? (
        <PaintPanel tone="check" role="group" aria-label="Delete all your steps?">
          <p><b>{onPhone ? 'Delete all your steps, on this phone and in your account?' : 'Delete all steps in your account?'} This cannot be undone.</b></p>
          {onPhone && <p>Step counting on this phone stops too.</p>}
          <ErrorNote error={remove.error} />
          <div className="form-buttons">
            <PaintButton busy={remove.isPending} busyLabel="Deleting" onClick={() => remove.mutate(undefined, { onSuccess: () => setAsking(false) })}>Delete for good</PaintButton>
            <PaintButton autoFocus variant="quiet" disabled={remove.isPending} onClick={() => { setAsking(false); setKept(true); remove.reset() }}>Keep my steps</PaintButton>
          </div>
        </PaintPanel>
      ) : (
        <>
          <p>This deletes every step that Evexia saved for you.</p>
          <div className="form-buttons">
            <PaintButton autoFocus={kept || done} variant="outline" onClick={() => { remove.reset(); setAsking(true) }}>Delete my steps</PaintButton>
          </div>
        </>
      )}
      {/* Always here, because screen readers only say a change of text. */}
      <p role="status" aria-label="Deleting steps">{done ? 'Deleted' : ''}</p>
    </div>
  )
}
