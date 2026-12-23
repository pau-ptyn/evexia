import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { post } from '../api/client'
import { signedIn } from '../api/queries'
import type { User, UserAndCode } from '../api/types'
import { Figure, Frieze, PaintButton, PaintChoice, PaintField, Logo, PaintPanel, Sea, Wall, type FriezeDay } from '../art'
import { Form, PasswordField } from '../components/Form'
import { ErrorNote } from '../components/Problem'
import { OfflineBar, Outside } from '../components/Shell'
import { Title } from '../components/Title'
import { useSlow } from '../components/hooks'
import { LOGO } from '../lib/brand'
import { passwordProblem, type Errors } from '../lib/formErrors'
import { useShowRecovery } from '../lib/recovery'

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
  return (
    <Wall className="welcome">
      <OfflineBar />
      <main className="page">
        <div className="welcome-top">
          <Logo variant={LOGO} size={44} withName />
        </div>
        <Frieze variant="week" days={HERO} hideLabels label="A painted week of exercise" />
        <div className="welcome-text">
          <Title>Gain or lose weight, one painted day at a time</Title>
          <p>Take a photo of your food to see about how much you ate. Follow a weekly exercise plan for home or the gym.</p>
        </div>
        <Sea className="page-sea">
          <div className="welcome-buttons">
            <PaintButton size="big" full onClick={() => navigate('/signup')}>Sign up</PaintButton>
            <PaintButton variant="outline" full onClick={() => navigate('/login')}>Log in</PaintButton>
            <PaintButton variant="quiet" busy={demo.isPending} busyLabel="Opening the sample account" onClick={() => demo.mutate()}>Try the sample account</PaintButton>
            <p role="status">{slow ? 'Waking up the server. This can take about a minute.' : ''}</p>
            <ErrorNote error={demo.error} />
          </div>
          <p className="disclaimer">For adults 18 and older. Estimates only, not medical advice. <Link to="/about">About the estimates</Link></p>
        </Sea>
      </main>
    </Wall>
  )
}

export function SignUp() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [invite, setInvite] = useState('')
  const [adult, setAdult] = useState(false)
  const client = useQueryClient()
  const showCode = useShowRecovery()
  const signUp = useMutation({
    mutationFn: () => post<UserAndCode>('/auth/signup', { email: email.trim(), password, invite_code: invite.trim(), is_adult: true }),
    onSuccess: ({ user, recovery_code }) => {
      showCode(recovery_code, '/setup')
      signedIn(client, user)
    },
  })
  const check = (): Errors => ({
    ...emailError(email),
    ...newPasswordError(password, 'password'),
    ...(invite.trim() ? {} : { invite_code: 'Enter the code you were given.' }),
    ...(adult ? {} : { is_adult: 'Evexia is only for adults. Tick this box if you are 18 or older.' }),
  })
  return (
    <Outside art={<Figure pose="lunge" size={300} />}>
      <Title back="/welcome">Sign up</Title>
      <Form fields={['email', 'password', 'invite_code', 'is_adult']} check={check} onSend={() => signUp.mutate()} error={signUp.error} busy={signUp.isPending} button="Sign up" busyLabel="Making your account">
        {(errors) => (
          <>
            <PaintField label="Email" type="email" autoComplete="email" autoCapitalize="none" value={email} error={errors.email} onChange={(e) => setEmail(e.target.value)} />
            <PasswordField help="10 characters or more. A few words together work well." autoComplete="new-password" value={password} error={errors.password} onChange={(e) => setPassword(e.target.value)} />
            <PaintField label="Invite code" help="Evexia is small, so each new person needs a code from the owner." autoComplete="off" autoCapitalize="characters" spellCheck={false} value={invite} error={errors.invite_code} onChange={(e) => setInvite(e.target.value)} />
            <div data-invalid={errors.is_adult ? true : undefined}>
              <PaintChoice type="checkbox" label="I am 18 or older" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
              {errors.is_adult && <p className="art-error">{errors.is_adult}</p>}
            </div>
          </>
        )}
      </Form>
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
      <p>New here? <Link to="/signup">Sign up</Link></p>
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
