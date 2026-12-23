import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { ApiError, post } from '../api/client'
import { signedIn } from '../api/queries'
import type { User, UserAndCode } from '../api/types'
import { Figure, Frieze, PaintButton, PaintField, Logo, PaintPanel, Sea, Wall, type FriezeDay } from '../art'
import { Form, PasswordField } from '../components/Form'
import { ErrorNote } from '../components/Problem'
import { OfflineBar, Outside } from '../components/Shell'
import { Title } from '../components/Title'
import { FROM_BEFORE, useSlow } from '../components/hooks'
import { passwordProblem, type Errors } from '../lib/formErrors'
import { isApp } from '../lib/native'
import { useShowRecovery } from '../lib/recovery'
import { clearStart, editStart, hasStarted, pageBeforeAccount, useStart } from '../lib/start'
import { TERMS } from '../lib/terms'

const HERO: FriezeDay[] = [
  { label: 'Mon', pose: 'squat', state: 'done' },
  { label: 'Tue', pose: 'press', state: 'done' },
  { label: 'Wed', pose: 'push', state: 'today' },
  { label: 'Thu', pose: 'rest', state: 'rest' },
  { label: 'Fri', pose: 'lunge', state: 'upcoming' },
  { label: 'Sat', pose: 'walk', state: 'upcoming' },
]

const emailError = (email: string): Errors => (/^\S+@\S+\.\S+$/.test(email.trim()) ? {} : { email: 'Enter your email, such as ana@example.com.' })
const newPasswordError = (password: string, field: string): Errors => {
  const problem = passwordProblem(password)
  return problem ? { [field]: problem } : {}
}

export function Welcome() {
  const client = useQueryClient()
  const navigate = useNavigate()
  const demo = useMutation({
    mutationFn: () => post<{ user: User }>('/auth/demo'),
    onSuccess: ({ user }) => {
      signedIn(client, user)
    },
  })
  const slow = useSlow(demo.isPending)
  const start = useStart()
  const started = hasStarted(start)
  const startOver = () => {
    clearStart()
    navigate('/start', FROM_BEFORE)
  }
  return (
    <Wall className="welcome">
      <OfflineBar />
      <main className="page">
        <div className="welcome-top">
          <Logo size={44} withName />
        </div>
        <Frieze variant="week" days={HERO} hideLabels label="A week of exercise" />
        <div className="welcome-text">
          <Title>Gain or lose weight, one stitch at a time</Title>
          <div>
          <p>Take a photo of your food to see about how much you ate. Follow a weekly exercise plan for home or the gym.</p>
          <p className="invite-note"><b>A new account needs an invite code from the owner of Evexia.</b> Have yours ready before you start.</p>
          </div>
        </div>
        <Sea className="page-sea">
          <div className="welcome-buttons">
            <PaintButton size="big" full onClick={() => navigate(started ? (pageBeforeAccount(start) ?? '/signup') : '/start', FROM_BEFORE)}>{started ? 'Continue' : 'Get started'}</PaintButton>
            {started && <PaintButton variant="quiet" onClick={startOver}>Start over</PaintButton>}
            <PaintButton variant="outline" full onClick={() => navigate('/login')}>I have an account</PaintButton>
            <PaintButton variant="quiet" busy={demo.isPending} busyLabel="Opening the sample account" onClick={() => demo.mutate()}>Try the sample account</PaintButton>
            <p role="status">{slow ? 'Waking up the server. This can take about a minute.' : ''}</p>
            <ErrorNote error={demo.error} />
          </div>
          <p className="disclaimer">For adults 18 and older. Estimates only, not medical advice.</p>
          <p className="disclaimer-links"><Link to="/about">About the estimates</Link><Link to="/terms">Terms and privacy</Link></p>
        </Sea>
      </main>
    </Wall>
  )
}

/** Comes last, after the choices and the terms. A wrong code here must not lose any of them. */
export function SignUp() {
  const start = useStart()
  const before = pageBeforeAccount(start)
  return before ? <Navigate to={before} replace /> : <AccountForm />
}

function AccountForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [invite, setInvite] = useState('')
  const client = useQueryClient()
  const showCode = useShowRecovery()
  const signUp = useMutation({
    mutationFn: () => post<UserAndCode>('/auth/signup', { email: email.trim(), password, invite_code: invite.trim(), is_adult: true, terms: TERMS }),
    onSuccess: ({ user, recovery_code }) => {
      editStart({ finished: true })
      showCode(recovery_code, '/setup') // saves the answers once the code is safe
      signedIn(client, user, true)
    },
  })
  const oldPage = signUp.error instanceof ApiError && signUp.error.fields.includes('terms')
  const check = (): Errors => ({
    ...emailError(email),
    ...newPasswordError(password, 'password'),
    ...(invite.trim() ? {} : { invite_code: 'Enter the code you were given.' }),
  })
  return (
    <Outside art={<Figure pose="lunge" size={300} />}>
      <Title back="/start/terms">Make your account</Title>
      <Form fields={['email', 'password', 'invite_code']} check={check} onSend={() => signUp.mutate()} error={oldPage ? null : signUp.error} busy={signUp.isPending} button="Make my account" busyLabel="Making your account">
        {(errors) => (
          <>
            <PaintField label="Email" type="email" autoComplete="email" autoCapitalize="none" value={email} error={errors.email} onChange={(e) => setEmail(e.target.value)} />
            <PasswordField help="10 characters or more. A few words together work well." autoComplete="new-password" value={password} error={errors.password} onChange={(e) => setPassword(e.target.value)} />
            <PaintField label="Invite code" help="The code you got from the owner of Evexia." autoComplete="off" autoCapitalize="characters" spellCheck={false} value={invite} error={errors.invite_code} onChange={(e) => setInvite(e.target.value)} />
          </>
        )}
      </Form>
      {oldPage && (
        <PaintPanel tone="check" role="alert" className="note">
          {isApp() ? (
            <p>The terms have changed. Update the Evexia app to read the new ones, then make your account.</p>
          ) : (
            <>
              <p>The terms have changed since this page was opened. Load the page again to read the new ones. Your choices are kept.</p>
              <div className="form-buttons"><PaintButton variant="outline" onClick={() => window.location.reload()}>Load the page again</PaintButton></div>
            </>
          )}
        </PaintPanel>
      )}
      <p>Already have an account? <Link to="/login">Log in</Link></p>
    </Outside>
  )
}

export function LogIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const client = useQueryClient()
  const { state } = useLocation()
  const logIn = useMutation({
    mutationFn: () => post<{ user: User }>('/auth/login', { email: email.trim(), password }),
    onSuccess: ({ user }) => {
      signedIn(client, user)
    },
  })
  return (
    <Outside art={<Figure pose="walk" size={300} />}>
      <Title back="/welcome">Log in</Title>
      {state?.gone && <PaintPanel role="status" className="note"><p>Your account and all its data are deleted.</p></PaintPanel>}
      <Form
        fields={['email']} check={() => ({ ...emailError(email), ...(password ? {} : { password: 'Enter your password.' }) })}
        onSend={() => logIn.mutate()} error={logIn.error} busy={logIn.isPending} button="Log in" busyLabel="Logging in"
      >
        {(errors) => (
          <>
            <PaintField label="Email" type="email" autoComplete="username" autoCapitalize="none" value={email} error={errors.email} onChange={(e) => setEmail(e.target.value)} />
            <PasswordField autoComplete="current-password" value={password} error={errors.password} onChange={(e) => setPassword(e.target.value)} />
          </>
        )}
      </Form>
      <p><Link to="/forgot">I forgot my password</Link></p>
      <p>New here? <Link to="/start">Get started</Link></p>
    </Outside>
  )
}

export function Forgot() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const client = useQueryClient()
  const showCode = useShowRecovery()
  const recover = useMutation({
    mutationFn: () => post<UserAndCode>('/auth/recover', { email: email.trim(), recovery_code: code.trim(), new_password: password }),
    onSuccess: ({ user, recovery_code }) => {
      showCode(recovery_code, '/')
      signedIn(client, user)
    },
  })
  return (
    <Outside art={<Figure pose="stretch" size={300} />}>
      <Title back="/login">Set a new password</Title>
      <p>Use the recovery code you saved when you signed up.</p>
      <Form
        fields={['email', 'recovery_code', 'new_password']}
        check={() => ({ ...emailError(email), ...(code.trim() ? {} : { recovery_code: 'Enter your recovery code.' }), ...newPasswordError(password, 'new_password') })}
        onSend={() => recover.mutate()} error={recover.error} busy={recover.isPending} button="Set new password"
      >
        {(errors) => (
          <>
            <PaintField label="Email" type="email" autoComplete="username" autoCapitalize="none" value={email} error={errors.email} onChange={(e) => setEmail(e.target.value)} />
            <PaintField label="Recovery code" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={code} error={errors.recovery_code} onChange={(e) => setCode(e.target.value)} />
            <PasswordField label="New password" help="10 characters or more." autoComplete="new-password" value={password} error={errors.new_password} onChange={(e) => setPassword(e.target.value)} />
          </>
        )}
      </Form>
      <p className="soft">No recovery code? Ask the owner of Evexia for a reset link.</p>
    </Outside>
  )
}

/** For the link the owner makes. The token is after "#", so it never reaches a server log. */
export function Reset() {
  const { hash } = useLocation()
  const navigate = useNavigate()
  const [token] = useState(() => new URLSearchParams(hash.slice(1)).get('token') ?? '')
  const [password, setPassword] = useState('')
  const client = useQueryClient()
  const showCode = useShowRecovery()
  useEffect(() => {
    if (hash) navigate('/reset', { replace: true }) // out of the address bar and the history
  }, [hash, navigate])
  const reset = useMutation({
    mutationFn: () => post<UserAndCode>('/auth/reset', { token, new_password: password }),
    onSuccess: ({ user, recovery_code }) => {
      showCode(recovery_code, '/')
      signedIn(client, user)
    },
  })
  return (
    <Outside art={<Figure pose="stretch" size={300} />}>
      <Title back="/login">Set a new password</Title>
      {token ? (
        <Form fields={['new_password']} check={() => newPasswordError(password, 'new_password')} onSend={() => reset.mutate()} error={reset.error} busy={reset.isPending} button="Set new password">
          {(errors) => <PasswordField label="New password" help="10 characters or more." autoComplete="new-password" value={password} error={errors.new_password} onChange={(e) => setPassword(e.target.value)} />}
        </Form>
      ) : (
        <>
          <p>This page needs the full reset link. Open the link again, or ask the owner of Evexia for a new one.</p>
          <p><Link to="/forgot">Use my recovery code instead</Link></p>
        </>
      )}
    </Outside>
  )
}
