import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { useMe, useProfile } from '../api/queries'
import { BadgeDrawing, LeafMeter, PaintButton, PaintChoice, PaintPanel, RewardCloth, Sea, WaveMeter } from '../art'
import { NewTermsQuestion } from '../components/NewTerms'
import { useSlow } from '../components/hooks'
import { ErrorNote, NotReady } from '../components/Problem'
import { Title } from '../components/Title'
import { dayInWords, today } from '../lib/dates'
import { uuid } from '../lib/draft'
import { count } from '../lib/numbers'
import { shrink } from '../lib/photo'
import {
  pesosText, pointsText, statusText, useAskReward, useCancelReward, useRewards, type Badge, type Points, type Reward, type RewardRequest, type Rules,
} from '../lib/rewards'
import '../styles/rewards.css'

const NAME = 'Points and rewards'
const SHOWN = 3

/** Points from real exercise, badges, and asking the owner for a reward. Evexia itself never sends money. */
export function Rewards() {
  const me = useMe()
  const profile = useProfile()
  const access = profile.data?.access
  const rewards = useRewards(access?.activity ?? false)
  if (!me.data || !access) return <NotReady of={[profile]} />
  if (!access.activity) {
    return (
      <div className="page">
        <Title back="/">{NAME}</Title>
        <PaintPanel className="note inset"><p>Points and rewards are not available with your health answers.</p></PaintPanel>
      </div>
    )
  }
  if (!rewards.data) return <NotReady of={[rewards]} />
  const { points, rules, badges } = rewards.data
  return (
    <div className="page">
      <Title back="/">{NAME}</Title>
      <Have points={points} rules={rules} />
      <div className="columns rewards">
        <RewardsPart sample={me.data.is_demo} agreed={me.data.terms_ok} />
        <Badges badges={badges} />
        <HowItWorks rules={rules} />
      </div>
    </div>
  )
}

function Have({ points, rules }: { points: Points; rules: Rules }) {
  const { today: day, week } = points
  return (
    <Sea className="points-sea" seed={47}>
      <section className="points-have" aria-label="Your points">
        <p className="points-big"><b>{count(points.available)}</b> <span>{points.available === 1 ? 'point' : 'points'} you can use</span></p>
        <div className="points-meters">
          <WaveMeter label="Today" value={day.total} target={rules.day_max} unit="points" />
          <LeafMeter label="This week" value={week.total} target={rules.week_max} unit="points" />
          {week.total >= rules.week_max && <p>This week is full. New points start on Monday.</p>}
        </div>
      </section>
    </Sea>
  )
}

/** Asking and the list of requests share what was just sent. */
function RewardsPart({ sample, agreed }: { sample: boolean; agreed: boolean }) {
  const query = useRewards()
  const { refetch } = query
  const [sent, setSent] = useState<RewardRequest | null>(null)
  const [removed, setRemoved] = useState(false)
  const [reading, setReading] = useState(false)
  const said = useRef<HTMLParagraphElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const agreedBefore = useRef(agreed)
  useEffect(() => {
    // The form that had the focus is gone, and the answer stands further down.
    if (sent) said.current?.focus()
  }, [sent])
  useEffect(() => {
    if (agreed && !agreedBefore.current) void refetch() // now the server may let this person ask
    agreedBefore.current = agreed
  }, [agreed, refetch])

  const { rewards, points, can_request, why_not, requests: saved } = query.data!
  // The new list from the server needs a moment.
  const requests = sent && !saved.some((r) => r.id === sent.id) ? [sent, ...saved] : saved
  const waiting = requests.some((r) => r.status === 'asked')
  const open = can_request && !waiting && !sample
  const old = !agreed && !sample

  if (reading && old) return <NewTermsQuestion onLater={() => setReading(false)} />
  return (
    <div className="rewards-ask">
      <section aria-labelledby="rewards-title">
        <h2 id="rewards-title">Rewards</h2>
        <p>Ask for a reward with your points. A person checks each request and pays it by hand, so it takes time and can be refused. Evexia itself never sends money.</p>
        {open && rewards.some((r) => r.enough) ? (
          <Ask rewards={rewards} available={points.available} onSent={(request) => { setRemoved(false); setSent(request) }} />
        ) : (
          <>
            {!open && <PaintPanel className="note"><p>{why_not ?? 'You can ask again after your open request is decided.'}</p></PaintPanel>}
            {old && <PaintButton variant="outline" onClick={() => setReading(true)}>Read the new terms</PaintButton>}
            <ul className="reward-list">
              {rewards.map((r) => (
                <li key={r.pesos}>
                  <RewardCloth pesos={r.pesos} size={92} />
                  <p><b>{pesosText(r.pesos)}</b><span className="soft">{priceText(r, points.available)}</span></p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      {(requests.length > 0 || sent) && (
        <section aria-labelledby="requests-title">
          <h2 id="requests-title" ref={heading} tabIndex={-1}>Your requests</h2>
          {sent && waiting && <p ref={said} tabIndex={-1} className="reward-sent">You asked for {pesosText(sent.pesos)}. The answer will show here.</p>}
          <p role="status" className="soft">{removed ? 'Request removed. You can use its points again.' : ''}</p>
          <Requests requests={requests} fixed={sample} onAsk={() => setRemoved(false)} onRemoved={() => { setRemoved(true); heading.current?.focus() }} />
        </section>
      )}
    </div>
  )
}

/** "1,000 points" and, with too few of them, how many are missing. */
const priceText = ({ points, enough }: Reward, available: number) =>
  enough ? pointsText(points) : <>{pointsText(points)}. <span className="reward-missing">You need {count(Math.max(1, points - available))} more.</span></>

interface AskProps {
  rewards: Reward[]
  available: number
  onSent: (request: RewardRequest) => void
}

function Ask({ rewards, available, onSent }: AskProps) {
  const [pesos, setPesos] = useState<number | null>(null)
  const [photo, setPhoto] = useState<{ picture: Blob; number: number } | null>(null)
  const [opening, setOpening] = useState(false)
  const [failed, setFailed] = useState(false)
  /** One for each attempt. A retry sends the same one, so the server never saves two. */
  const [clientId, setClientId] = useState(uuid)
  const [noAmount, setNoAmount] = useState(false)
  const question = useRef<HTMLFieldSetElement>(null)
  const album = useRef<HTMLInputElement>(null)
  /** The number of the newest choice. A slower, older one is ignored. */
  const latest = useRef(0)
  /** A double tap comes before the button knows that it is busy. */
  const sending = useRef(false)
  const ask = useAskReward()
  const slow = useSlow(ask.isPending)
  const id = useId()

  const change = () => {
    ask.reset()
    setClientId(uuid())
  }
  const pick = (value: number) => {
    if (sending.current) return
    change()
    setNoAmount(false)
    setPesos(value)
  }
  const choose = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const chosen = input.files?.[0]
    if (!chosen || sending.current) return
    const mine = ++latest.current
    setOpening(true)
    setFailed(false)
    // Android lends the picture only for a short time, so a copy is used. It is made smaller now and not when it is
    // sent: the person then sees the same picture as the owner, and can tell if the code is still sharp.
    const small = await chosen.arrayBuffer().then((bytes) => shrink(new File([bytes], chosen.name, { type: chosen.type })), () => null)
    if (mine !== latest.current) return
    input.value = '' // so the same picture can be chosen again
    setOpening(false)
    setFailed(!small)
    if (!small) return
    change()
    setPhoto({ picture: small, number: mine })
  }
  const send = () => {
    if (sending.current || opening || !photo) return
    if (pesos === null) {
      setNoAmount(true)
      question.current?.querySelector<HTMLElement>('input:enabled')?.focus()
      return
    }
    sending.current = true
    ask.mutate({ pesos, photo: photo.picture, client_id: clientId }, { onSuccess: onSent, onSettled: () => { sending.current = false } })
  }
  const openAlbum = () => !sending.current && album.current?.click()

  return (
    <div className="reward-form">
      <fieldset ref={question} className="question">
        <legend>How much do you want to ask for?</legend>
        <div className="choices">
          {rewards.map((r) => (
            <PaintChoice
              key={r.pesos} name="reward" className="reward-choice" label={pesosText(r.pesos)} help={priceText(r, available)} disabled={!r.enough}
              aria-describedby={noAmount ? `${id}-error` : undefined} checked={pesos === r.pesos} onChange={() => pick(r.pesos)} drawing={<RewardCloth pesos={r.pesos} size={76} />}
            />
          ))}
        </div>
        {noAmount && <p id={`${id}-error`} className="art-error">Choose an amount first.</p>}
      </fieldset>
      <section className="stack" aria-labelledby={`${id}-qr`}>
        <h3 id={`${id}-qr`}>Your QR code</h3>
        <p>In GCash or MariBank, open your own QR code to receive money. Save it or take a screenshot, then choose that picture here.</p>
        <p className="soft">Only the owner of Evexia sees the picture, to pay you. It is deleted when your request is paid, refused or removed. The owner also sees your email address and the exercise behind your points.</p>
        <input ref={album} type="file" accept="image/*" hidden data-testid="qr" onChange={choose} />
        {photo && <QrPreview key={photo.number} photo={photo.picture} />}
        {failed && <p role="alert"><b>We could not open this picture. Please choose it again.</b></p>}
        <PaintButton variant={photo ? 'quiet' : 'outline'} full={!photo} busy={opening} busyLabel="Opening your picture" onClick={openAlbum}>{photo ? 'Choose another picture' : 'Choose the QR picture'}</PaintButton>
        <ErrorNote error={ask.isPending ? null : ask.error} />
        {photo && <PaintButton size="big" full busy={ask.isPending} busyLabel="Sending your request" onClick={send}>{pesos === null ? 'Ask for a reward' : `Ask for ${pesosText(pesos)}`}</PaintButton>}
        <p role="status" className="soft form-slow">{slow ? 'Waking up the server. This can take about a minute.' : ''}</p>
      </section>
    </div>
  )
}

function QrPreview({ photo }: { photo: Blob }) {
  const [broken, setBroken] = useState(false)
  const show = useCallback((img: HTMLImageElement) => {
    const url = URL.createObjectURL(photo)
    img.src = url
    return () => URL.revokeObjectURL(url)
  }, [photo])
  if (broken) return <PaintPanel className="note"><p>We cannot show this picture here, but you can still send it.</p></PaintPanel>
  return (
    <figure className="qr-preview">
      <img ref={show} alt="The QR picture you chose" onError={() => setBroken(true)} />
      <figcaption>Is the whole code in the picture, and sharp?</figcaption>
    </figure>
  )
}

interface RequestsProps {
  requests: RewardRequest[]
  /** The sample account cannot remove anything. */
  fixed: boolean
  onAsk: () => void
  onRemoved: () => void
}

function Requests({ requests, ...rest }: RequestsProps) {
  const [all, setAll] = useState(false)
  return (
    <>
      <ul className="requests">{(all ? requests : requests.slice(0, SHOWN)).map((r) => <Row key={r.id} request={r} {...rest} />)}</ul>
      {!all && requests.length > SHOWN && <PaintButton variant="quiet" onClick={() => setAll(true)}>Show older requests</PaintButton>}
    </>
  )
}

const dayOf = (at: string) => dayInWords(today(new Date(at)))

function Row({ request, fixed, onAsk, onRemoved }: Omit<RequestsProps, 'requests'> & { request: RewardRequest }) {
  const [asking, setAsking] = useState(false)
  const [kept, setKept] = useState(false)
  const remove = useCancelReward()
  const status = remove.isSuccess ? 'cancelled' : request.status // the new list needs a moment
  const amount = pesosText(request.pesos)
  return (
    <li>
      <div className="request-text">
        <p><b>{amount}</b> <span className={`request-status is-${status}`}>{statusText({ status })}</span></p>
        <p className="soft">Asked on {dayOf(request.asked_at)}, {pointsText(request.points)}</p>
        {request.decided_at && (status === 'paid' || status === 'refused') && <p className="soft">{statusText({ status })} on {dayOf(request.decided_at)}</p>}
        {request.note && <p>{status === 'refused' ? 'Reason: ' : 'Note: '}{request.note}</p>}
      </div>
      {status === 'asked' && !fixed && (asking ? (
        <div role="group" aria-label={`Remove your request for ${amount}?`} className="request-ask">
          <PaintButton autoFocus variant="outline" busy={remove.isPending} busyLabel="Removing" onClick={() => void remove.mutateAsync(request.id).then(onRemoved, () => {})}>Remove request</PaintButton>
          <PaintButton variant="quiet" onClick={() => { setAsking(false); setKept(true); remove.reset() }}>Keep it</PaintButton>
        </div>
      ) : (
        <PaintButton autoFocus={kept} variant="quiet" aria-label={`Remove your request for ${amount}`} onClick={() => { setAsking(true); onAsk() }}>Remove</PaintButton>
      ))}
      <ErrorNote error={remove.error} />
    </li>
  )
}

function Badges({ badges }: { badges: Badge[] }) {
  return (
    <section aria-labelledby="badges-title">
      <h2 id="badges-title">Badges</h2>
      <ul className="badges">
        {badges.map(({ id, name, text, have, need, earned_on }) => (
          <li key={id}>
            <BadgeDrawing id={id} earned={earned_on !== null} size={84} />
            <div>
              <h3>{name}</h3>
              {earned_on !== null ? (
                <p>{text}. <span className="soft badge-day">Earned on {dayInWords(earned_on)}</span></p>
              ) : (
                <LeafMeter label={text} value={have} target={need} unit="" />
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function HowItWorks({ rules }: { rules: Rules }) {
  return (
    <section aria-labelledby="how-title">
      <h2 id="how-title">How points work</h2>
      <ul className="facts">
        <li>Steps: 1 point for every {count(rules.steps_per_point)} steps, at most {rules.steps_max} a day.</li>
        <li>Camera checks: 1 point for every {rules.reps_per_point} squats or push-ups, or {rules.seconds_per_point} seconds of plank, at most {rules.exercise_max} a day.</li>
        <li>At most {rules.day_max} points a day and {rules.week_max} a week, Monday to Sunday. {Math.ceil(rules.week_max / rules.day_max)} full days fill a week, so there is room for rest.</li>
        <li>You lose nothing on a rest day. Food and weight never give points.</li>
        <li>If you delete steps or a check, its points go too.</li>
        <li>Points are not money.</li>
      </ul>
    </section>
  )
}
