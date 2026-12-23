import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, post } from '../../api/client'
import { forget } from '../../api/queries'
import type { User, UserAndCode } from '../../api/types'
import { PaintButton, PaintPanel } from '../../art'
import { Form, PasswordField } from '../../components/Form'
import { ErrorNote } from '../../components/Problem'
import { passwordProblem, type Errors } from '../../lib/formErrors'
import { useShowRecovery } from '../../lib/recovery'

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
    mutationFn: () => api<unknown>('/auth/export'),
    onSuccess: (data) => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
      Object.assign(document.createElement('a'), { href: url, download: 'evexia-data.json' }).click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    },
  })
}

export function YourData({ user }: { user: User }) {
  const client = useQueryClient()
  const download = useDownload()
  const logOut = useMutation({
    mutationFn: () => post('/auth/logout'),
    onSuccess: () => {
      forget(client, 'logged_out')
    },
  })
  return (
    <>
      <div className="data-part">
        <h3>Download</h3>
        <p>Everything Evexia keeps about you, in one JSON file.</p>
        <div className="form-buttons">
          <PaintButton variant="outline" busy={download.isPending} busyLabel="Getting your data" onClick={() => download.mutate()}>Download my data</PaintButton>
          <span role="status">{download.isSuccess ? 'Downloaded' : ''}</span>
        </div>
        <ErrorNote error={download.error} />
      </div>
      <div className="data-part">
        <h3>Log out</h3>
        <p>{user.is_demo ? 'Leave the sample account.' : 'Your data stays in your account.'}</p>
        <div className="form-buttons"><PaintButton variant="outline" busy={logOut.isPending} busyLabel="Logging out" onClick={() => logOut.mutate()}>Log out</PaintButton></div>
        <ErrorNote error={logOut.error} />
      </div>
      <DeleteAccount isDemo={user.is_demo} />
    </>
  )
}

function DeleteAccount({ isDemo }: { isDemo: boolean }) {
  const [asking, setAsking] = useState(false)
  const [password, setPassword] = useState('')
  const client = useQueryClient()
  const remove = useMutation({
    mutationFn: () => api('/auth/me', { method: 'DELETE', body: { password } }),
    onSuccess: () => {
      forget(client, 'deleted')
    },
  })
  return (
    <div className="data-part">
      <h3>Delete account</h3>
      {isDemo ? (
        <p>The sample account cannot be deleted.</p>
      ) : !asking ? (
        <>
          <p>This deletes your account and everything in it.</p>
          <div className="form-buttons"><PaintButton variant="outline" onClick={() => setAsking(true)}>Delete my account</PaintButton></div>
        </>
      ) : (
        <PaintPanel tone="check" role="group" aria-label="Delete your account?">
          <p><b>Delete your account and all your meals, weights and plans? This cannot be undone.</b></p>
          <p>Download your data first if you want to keep it.</p>
          <Form
            fields={['password']} check={(): Errors => (password ? {} : { password: 'Enter your password to delete the account.' })}
            onSend={() => remove.mutate()} error={remove.error} busy={remove.isPending} button="Delete for good" busyLabel="Deleting"
            more={<PaintButton variant="quiet" onClick={() => { setAsking(false); setPassword(''); remove.reset() }}>Keep my account</PaintButton>}
          >
            {(errors) => <PasswordField autoFocus label="Your password" autoComplete="current-password" value={password} error={errors.password} onChange={(e) => setPassword(e.target.value)} />}
          </Form>
        </PaintPanel>
      )}
    </div>
  )
}
