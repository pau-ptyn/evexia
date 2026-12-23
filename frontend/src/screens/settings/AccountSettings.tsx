import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, post } from '../../api/client'
import { forget } from '../../api/queries'
import type { User, UserAndCode } from '../../api/types'
import { PaintButton, PaintPanel } from '../../art'
import { Form, PasswordField } from '../../components/Form'
import { ErrorNote } from '../../components/Problem'
import { passwordProblem, type Errors } from '../../lib/formErrors'
import { saveFile } from '../../lib/native'
import { useShowRecovery } from '../../lib/recovery'
import { saveSteps, stepsPlace, stopAndClear } from '../../lib/steps'
import { DeleteSteps } from './StepSettings'

export function PasswordSettings() {
  const [password, setPassword] = useState('')
  const [next, setNext] = useState('')
  const client = useQueryClient()
  const showCode = useShowRecovery()
  const change = useMutation({
    mutationFn: () => post<UserAndCode>('/auth/password', { password, new_password: next }),
    onSuccess: ({ user, recovery_code }) => {
      client.setQueryData(['me'], user)
      showCode(recovery_code, '/settings')
    },
  })
  const check = (): Errors => {
    const problem = passwordProblem(next)
    return { ...(password ? {} : { password: 'Enter the password you use now.' }), ...(problem ? { new_password: problem } : {}) }
  }
  return (
    <>
      <p>Other phones and computers are logged out. You get a new recovery code, and the old one stops working.</p>
      <Form fields={['password', 'new_password']} check={check} onSend={() => change.mutate()} error={change.error} busy={change.isPending} button="Change password">
        {(errors) => (
          <>
            <PasswordField label="Password now" autoComplete="current-password" value={password} error={errors.password} onChange={(e) => setPassword(e.target.value)} />
            <PasswordField label="New password" help="10 characters or more." autoComplete="new-password" value={next} error={errors.new_password} onChange={(e) => setNext(e.target.value)} />
          </>
        )}
      </Form>
    </>
  )
}

function useDownload() {
  return useMutation({
    mutationFn: async () => saveFile('evexia-data.json', JSON.stringify(await api<unknown>('/auth/export'), null, 2)),
  })
}

interface YourDataProps {
  user: User
  /** One level below the heading above it. */
  heading?: 'h2' | 'h3'
  /** The health answers hide calories, but the file has everything. */
  caloriesHidden?: boolean
  /** The Steps section is hidden, so the steps saved before can be deleted here. */
  stepsHidden?: boolean
}

export function YourData({ user, heading: Heading = 'h2', caloriesHidden, stepsHidden }: YourDataProps) {
  const client = useQueryClient()
  const download = useDownload()
  const logOut = useMutation({
    mutationFn: async () => {
      await saveSteps(user.id, user.steps_deleted_at ?? null).catch(() => {}) // the steps of the last few minutes
      await post('/auth/logout')
    },
    onSuccess: async () => {
      if (!user.is_demo) await stopAndClear() // the phone can hold the numbers of a real person
      forget(client, 'logged_out')
    },
  })
  return (
    <>
      <div className="data-part">
        <Heading>Download</Heading>
        <p>Everything Evexia keeps about you, in one JSON file.</p>
        {caloriesHidden && <p>This file can include calories, weights and meals that Evexia hides from you now.</p>}
        <div className="form-buttons">
          <PaintButton variant="outline" busy={download.isPending} busyLabel="Getting your data" onClick={() => download.mutate()}>Download my data</PaintButton>
          <span role="status">{download.data ? 'Downloaded' : ''}</span>
        </div>
        <ErrorNote error={download.error} />
      </div>
      <div className="data-part">
        <Heading>Log out</Heading>
        <p>{user.is_demo ? 'Leave the sample account.' : 'Your data stays in your account.'}</p>
        <div className="form-buttons"><PaintButton variant="outline" busy={logOut.isPending} busyLabel="Logging out" onClick={() => logOut.mutate()}>Log out</PaintButton></div>
        <ErrorNote error={logOut.error} />
      </div>
      {stepsHidden && !user.is_demo && <div className="data-part"><DeleteSteps heading={Heading} /></div>}
      <DeleteAccount isDemo={user.is_demo} heading={Heading} />
    </>
  )
}

function DeleteAccount({ isDemo, heading: Heading }: { isDemo: boolean; heading: 'h2' | 'h3' }) {
  const [asking, setAsking] = useState(false)
  const [kept, setKept] = useState(false)
  const [password, setPassword] = useState('')
  const client = useQueryClient()
  const remove = useMutation({
    mutationFn: () => api('/auth/me', { method: 'DELETE', body: { password } }),
    onSuccess: async () => {
      await stopAndClear()
      forget(client, 'deleted')
    },
  })
  return (
    <div className="data-part">
      <Heading>Delete account</Heading>
      {isDemo ? (
        <p>The sample account cannot be deleted.</p>
      ) : !asking ? (
        <>
          <p>This deletes your account and everything in it.</p>
          <div className="form-buttons"><PaintButton autoFocus={kept} variant="outline" onClick={() => setAsking(true)}>Delete my account</PaintButton></div>
        </>
      ) : (
        <PaintPanel tone="check" role="group" aria-label="Delete your account?">
          <p><b>Delete your account and all your meals, weights, plans, steps and camera checks? This cannot be undone.</b></p>
          <p>Download your data first if you want to keep it.</p>
          {/* Such a phone stops by itself only when the app is opened again. */}
          {stepsPlace() === 'website' && <p>If your phone counts steps, turn that off in the app first.</p>}
          <Form
            fields={['password']} check={(): Errors => (password ? {} : { password: 'Enter your password to delete the account.' })}
            onSend={() => remove.mutate()} error={remove.error} busy={remove.isPending} button="Delete for good" busyLabel="Deleting"
            more={<PaintButton variant="quiet" onClick={() => { setAsking(false); setKept(true); setPassword(''); remove.reset() }}>Keep my account</PaintButton>}
          >
            {(errors) => <PasswordField autoFocus label="Your password" autoComplete="current-password" value={password} error={errors.password} onChange={(e) => setPassword(e.target.value)} />}
          </Form>
        </PaintPanel>
      )}
    </div>
  )
}
