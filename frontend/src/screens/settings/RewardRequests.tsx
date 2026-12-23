import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { ApiError } from '../../api/client'
import { PaintButton, PaintField, PaintPanel } from '../../art'
import { Form } from '../../components/Form'
import { ErrorNote } from '../../components/Problem'
import { focusTitle, useSlow } from '../../components/hooks'
import { repsText, timeText } from '../../lib/checks'
import { dayInWords, longDate, shortDate, shortDay, today } from '../../lib/dates'
import type { Errors } from '../../lib/formErrors'
import { count } from '../../lib/numbers'
import { pesosText, pointsText, statusText, useDecideReward, useOwnerRequests, useQrPicture, type OwnerRequest, type ProofDay } from '../../lib/rewards'

type Heading = 'h2' | 'h3'
type Decision = 'paid' | 'refused'
/** What happened last. The request itself has moved down or away by then. `late`: somebody was faster. */
interface Outcome { request: OwnerRequest; decision: Decision; late?: boolean }

const DAYS_FIRST = 5
const MOST_LETTERS = 200
const CLOCK = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' })

const dayOf = (at: string) => today(new Date(at))
const timeOf = (at: string) => `${longDate(dayOf(at))}, ${CLOCK.format(new Date(at))}`

export function RewardRequests({ heading: Heading = 'h2' }: { heading?: Heading }) {
  const list = useOwnerRequests()
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  /** Answers of the server that the list may not have yet. */
  const [decided, setDecided] = useState<Record<string, OwnerRequest>>({})
  const said = useRef<HTMLDivElement>(null)
  const slow = useSlow(!list.data && list.isFetching)

  // The buttons that had the focus are gone.
  useEffect(() => {
    if (outcome) said.current?.focus()
  }, [outcome])

  const again = () => {
    focusTitle() // this button goes away
    void list.refetch()
  }
  const failed = list.error && (
    <>
      <ErrorNote error={list.error} />
      <div className="form-buttons"><PaintButton variant="outline" onClick={again}>Try again</PaintButton></div>
    </>
  )
  if (!list.data) return failed || <p role="status">{slow ? 'Waking up the server. This can take about a minute.' : 'Getting the requests'}</p>

  const all = list.data.map((r) => (r.status === 'asked' || r.status === 'cancelled' ? (decided[r.id] ?? r) : r))
  const waiting = all.filter((r) => r.status === 'asked')
  const done = all.filter((r) => r.status !== 'asked')
  const finish = (o: Outcome) => {
    if (!o.late) setDecided((d) => ({ ...d, [o.request.id]: o.request }))
    setOutcome(o)
  }
  return (
    <>
      {outcome && (
        <PaintPanel key={outcome.request.id} ref={said} tabIndex={-1} role="group" aria-label="What happened" tone={outcome.late ? 'check' : 'light'} className="note">
          <OutcomeText {...outcome} now={all.find((r) => r.id === outcome.request.id)} />
        </PaintPanel>
      )}
      {failed}
      <p>Evexia sends no money. You send it yourself with GCash or your bank, then come back here and press "I paid it".</p>
      <p>The QR picture is deleted when you decide.</p>
      {waiting.length ? (
        <ul className="owner-requests" aria-label="Waiting for you">
          {waiting.map((r) => <Waiting key={r.id} request={r} heading={Heading} onDone={finish} />)}
        </ul>
      ) : (
        <p><b>Nobody is waiting.</b> New requests appear here.</p>
      )}
      {done.length > 0 && (
        <div className="owner-requests-done">
          <Heading>Decided before</Heading>
          <ul>
            {done.map((r) => (
              <li key={r.id}>
                <p><b>{pesosText(r.pesos)}, {statusText(r).toLowerCase()}</b> <span className="soft">{dayInWords(dayOf(r.decided_at ?? r.asked_at))}</span></p>
                <p className="owner-request-text">{r.email}</p>
                {r.note && <p className="owner-request-text">Reason: {r.note}</p>}
                {r.status === 'cancelled' && <PaidAnyway request={r} onDone={finish} />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

function OutcomeText({ request, decision, late, now }: Outcome & { now?: OwnerRequest }) {
  const what = `${pesosText(request.pesos)} for ${request.email}`
  if (!late) return <p><b>{decision === 'paid' ? 'Marked as paid' : 'Refused'}:</b> {what}. The QR picture is deleted.</p>
  // The first press can arrive although its answer got lost. Then all is well.
  if (now?.status === decision) return <p>{what} was already saved as {statusText(now).toLowerCase()}.</p>
  return (
    <>
      <p><b>Your answer was not saved.</b> {what} {now?.status === 'cancelled' ? 'was removed by the person.' : `was already ${now && now.status !== 'asked' ? statusText(now).toLowerCase() : 'decided or removed'}.`}</p>
      <p>{decision === 'paid' ? 'If you sent the money, tell the person.' : 'You have nothing more to do.'}</p>
    </>
  )
}

function Waiting({ request: r, heading: Heading, onDone }: { request: OwnerRequest; heading: Heading; onDone: (o: Outcome) => void }) {
  const [asking, setAsking] = useState<Decision | null>(null)
  const [before, setBefore] = useState<Decision | null>(null)
  const [note, setNote] = useState('')
  const decide = useDecideReward()
  const sending = useRef(false) // a second tap can come before the button knows that it is busy
  const money = pesosText(r.pesos)

  const send = (decision: Decision) => {
    if (sending.current) return
    sending.current = true
    decide.mutateAsync({ id: r.id, decision, note: decision === 'refused' ? note.trim() : null }).then(
      (request) => onDone({ request, decision }),
      (e) => {
        sending.current = false
        if (isLate(e)) onDone({ request: r, decision, late: true })
      },
    )
  }
  const close = () => {
    setBefore(asking)
    setAsking(null)
    decide.reset()
  }
  const error = isLate(decide.error) ? null : decide.error
  const check = (): Errors => (note.trim() ? {} : { note: 'Write a short reason. The person can read it.' })
  return (
    <li>
      <Heading className="owner-request-text">{money} for {r.email}</Heading>
      <p>Asked on {timeOf(r.asked_at)}. Uses {pointsText(r.points)}.</p>
      <p className="soft">{r.emailed_at ? 'An email about this was sent to you.' : 'No email about this was sent to you.'}</p>
      <Proof request={r} />
      {r.has_qr ? <Qr request={r} /> : <p>There is no QR picture for this request.</p>}
      {asking === 'paid' ? (
        <PaintPanel tone="check" role="group" aria-label={`Did you send ${money} to this person?`}>
          <p><b>Did you send {money} to this person?</b></p>
          <p className="owner-request-text">{r.email}</p>
          <p>You cannot change this later.</p>
          <ErrorNote error={decide.isPending ? null : error} />
          <div className="form-buttons">
            {/* A double tap on "I paid it" must not answer this too. */}
            <PaintButton busy={decide.isPending} busyLabel="Saving" onClick={(e: MouseEvent) => e.detail < 2 && send('paid')}>Yes, I sent {money}</PaintButton>
            <PaintButton autoFocus variant="quiet" disabled={decide.isPending} onClick={close}>Not yet</PaintButton>
          </div>
        </PaintPanel>
      ) : asking === 'refused' ? (
        <PaintPanel tone="check" role="group" aria-label={`Refuse ${money}?`}>
          <p><b>Refuse {money}?</b> The person gets the points back. You cannot change this later.</p>
          <Form
            fields={['note']} check={check} onSend={() => send('refused')} error={error} busy={decide.isPending} button={`Refuse ${money}`}
            more={<PaintButton variant="quiet" disabled={decide.isPending} onClick={close}>Do not refuse</PaintButton>}
          >
            {(errors) => (
              <PaintField
                as="textarea" autoFocus label="Reason" help={`The person can read it. ${note.length} of ${MOST_LETTERS} letters.`} maxLength={MOST_LETTERS}
                value={note} error={errors.note} onChange={(e) => setNote(e.target.value)}
              />
            )}
          </Form>
        </PaintPanel>
      ) : (
        <div className="form-buttons">
          <PaintButton autoFocus={before === 'paid'} onClick={() => setAsking('paid')}>I paid it</PaintButton>
          <PaintButton autoFocus={before === 'refused'} variant="outline" onClick={() => setAsking('refused')}>Refuse</PaintButton>
        </div>
      )}
    </li>
  )
}

/** The person can remove a request just after the money was sent. Then the points must still be used. */
function PaidAnyway({ request, onDone }: { request: OwnerRequest; onDone: (o: Outcome) => void }) {
  const [asking, setAsking] = useState(false)
  const decide = useDecideReward()
  const money = pesosText(request.pesos)
  if (!asking) return <PaintButton variant="quiet" aria-label={`I already paid this: ${money} for ${request.email}`} onClick={() => setAsking(true)}>I already paid this</PaintButton>
  const send = () => void decide.mutateAsync({ id: request.id, decision: 'paid', note: null }).then((r) => onDone({ request: r, decision: 'paid' }), () => {})
  return (
    <PaintPanel tone="check" role="group" aria-label={`Did you send ${money} before it was removed?`}>
      <p><b>Did you send {money} before it was removed?</b> The person's points are then used.</p>
      <ErrorNote error={decide.isPending ? null : decide.error} />
      <div className="form-buttons">
        <PaintButton busy={decide.isPending} busyLabel="Saving" onClick={(e: MouseEvent) => e.detail < 2 && !decide.isPending && send()}>Yes, I sent {money}</PaintButton>
        <PaintButton autoFocus variant="quiet" disabled={decide.isPending} onClick={() => setAsking(false)}>No</PaintButton>
      </div>
    </PaintPanel>
  )
}

const isLate = (e: unknown) => e instanceof ApiError && (e.code === 'already_decided' || e.code === 'request_not_found')

/** Only what was done that day: "5,200 steps, 20 squats, plank 45 seconds" */
const doneText = (d: ProofDay) =>
  [
    d.steps && `${count(d.steps)} ${d.steps === 1 ? 'step' : 'steps'}`,
    d.squats && repsText('squat', d.squats),
    d.push_ups && repsText('push_up', d.push_ups),
    d.plank_seconds && `plank ${timeText(d.plank_seconds)}`,
  ].filter(Boolean).join(', ')

function Proof({ request: { proof } }: { request: OwnerRequest }) {
  const { days } = proof
  const more = days.slice(DAYS_FIRST)
  return (
    <div className="owner-proof">
      <p><b>What the app recorded</b></p>
      <p>{pointsText(proof.earned)} earned in all, {count(proof.spent_before)} used before.</p>
      <Days days={days.slice(0, DAYS_FIRST)} label="Newest days with points" />
      {more.length > 0 && (
        <details>
          <summary>{more.length} more {more.length === 1 ? 'day' : 'days'}</summary>
          <Days days={more} label="Days before" />
        </details>
      )}
    </div>
  )
}

const Days = ({ days, label }: { days: ProofDay[]; label: string }) => (
  <ul aria-label={label} className="owner-proof-days">
    {days.map((d) => (
      <li key={d.date}>
        <b>{shortDay(d.date)} {shortDate(d.date)}</b> <span>{pointsText(d.points)}</span> <span className="owner-proof-done">{doneText(d)}</span>
      </li>
    ))}
  </ul>
)

function Qr({ request }: { request: OwnerRequest }) {
  const [open, setOpen] = useState(false)
  const [tries, setTries] = useState(0)
  return (
    <div className="owner-qr">
      <PaintButton variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide the QR code' : 'Show the QR code'}</PaintButton>
      {open && <QrPicture key={tries} request={request} onAgain={() => setTries(tries + 1)} />}
    </div>
  )
}

function QrPicture({ request, onAgain }: { request: OwnerRequest; onAgain: () => void }) {
  const { url, error } = useQrPicture(request.id)
  if (error) {
    return (
      <>
        <ErrorNote error={error} />
        <PaintButton variant="quiet" onClick={onAgain}>Try to get the picture again</PaintButton>
      </>
    )
  }
  if (!url) return <p role="status">Getting the picture</p>
  return (
    <>
      <p>Scan it with another phone. Check the name before you send {pesosText(request.pesos)}.</p>
      <img src={url} alt={`QR code of ${request.email}`} />
    </>
  )
}
