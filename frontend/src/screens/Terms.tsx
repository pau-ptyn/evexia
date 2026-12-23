import { Link, Navigate, useNavigate } from 'react-router'
import { useMe } from '../api/queries'
import { Figure, PaintButton, Wall } from '../art'
import { Form, TickBox } from '../components/Form'
import { NotReady } from '../components/Problem'
import { useBack } from '../components/hooks'
import { Outside, Shell } from '../components/Shell'
import { Title } from '../components/Title'
import type { Errors } from '../lib/formErrors'
import { editStart, firstMissing, stepsFor, useStart } from '../lib/start'
import { TERMS, TERMS_TEXT, versionText } from '../lib/terms'

function TermsText() {
  return (
    <div className="reading">
      {TERMS_TEXT.map(({ title, text }) => (
        <section key={title}>
          <h2>{title}</h2>
          {text.map((t) => <p key={t}>{t}</p>)}
        </section>
      ))}
    </div>
  )
}

/** For everyone, at any time. */
export function Terms() {
  const me = useMe()
  if (me.isPending) return <Wall><NotReady of={[me]} /></Wall>
  if (me.data) {
    return <Shell flow><div className="page"><Title back="/settings" note={versionText}>Terms and privacy</Title><TermsText /></div></Shell>
  }
  return (
    <Outside art={<Figure pose="walk" size={300} />}>
      <Title back="/welcome" note={versionText}>Terms and privacy</Title>
      <TermsText />
      <p><Link to="/welcome">Go to the start page</Link></p>
    </Outside>
  )
}

/** After the choices and before the account. */
export function AgreeToTerms() {
  const start = useStart()
  const navigate = useNavigate()
  const back = useBack(`/start?step=${stepsFor(start).length}`)
  const missing = firstMissing(start)
  if (missing) return <Navigate to={`/start?step=${missing}`} replace />
  const agreed = start.agreed === TERMS
  const check = (): Errors => ({
    ...(start.adult ? {} : { adult: 'Evexia is only for adults. Tick this box if you are 18 or older.' }),
    ...(agreed ? {} : { agreed: 'Please agree before you make an account.' }),
  })
  return (
    <Outside art={<Figure pose="walk" size={300} />}>
      <Title note={versionText}>Terms and privacy</Title>
      <TermsText />
      <Form
        fields={[]} check={check} onSend={() => navigate('/signup')} error={null} busy={false} button="Continue" className="agree"
        more={<PaintButton variant="quiet" onClick={back}>Back</PaintButton>}
      >
        {(errors) => (
          <>
            <TickBox label="I am 18 or older" checked={start.adult} error={errors.adult} onChange={(adult) => editStart({ adult })} />
            <TickBox label="I agree to the terms and the privacy notice" checked={agreed} error={errors.agreed} onChange={(yes) => editStart({ agreed: yes ? TERMS : null })} />
          </>
        )}
      </Form>
    </Outside>
  )
}
