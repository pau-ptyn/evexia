import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { post } from '../api/client'
import type { User } from '../api/types'
import { PaintButton } from '../art'
import type { Errors } from '../lib/formErrors'
import { TERMS, TERMS_TEXT, versionText } from '../lib/terms'
import { Form, TickBox } from './Form'
import '../styles/check.css'

type Part = (typeof TERMS_TEXT)[number]
const NEW = 'Steps and the camera check'
const isNew = ({ title }: Part) => title === NEW
const texts = ({ text }: Part) => text.map((t) => <p key={t}>{t}</p>)

/** For people who agreed to an older version. Asked before steps or the camera check, because only those collect something new. */
export function NewTermsQuestion({ onLater }: { onLater: () => void }) {
  const client = useQueryClient()
  const [agreed, setAgreed] = useState(false)
  const accept = useMutation({
    mutationFn: () => post<{ user: User }>('/auth/terms', { terms: TERMS }),
    onSuccess: ({ user }) => client.setQueryData(['me'], user),
  })
  return (
    <section className="narrow stack" aria-label="New terms">
      <h2>The terms have changed</h2>
      <p>Steps and the camera check save something new, so please read this first. {versionText}.</p>
      <div className="reading">
        {TERMS_TEXT.filter(isNew).map((part) => (
          <section key={part.title}>
            <h3>What is new</h3>
            <h4>{part.title}</h4>
            {texts(part)}
          </section>
        ))}
        {TERMS_TEXT.filter((part) => !isNew(part)).map((part) => (
          <section key={part.title}>
            <h3>{part.title}</h3>
            {texts(part)}
          </section>
        ))}
      </div>
      <Form
        check={(): Errors => (agreed ? {} : { terms: 'Please tick this box, or choose Not now.' })}
        onSend={() => accept.mutate()}
        fields={[]} error={accept.error} busy={accept.isPending} button="Agree"
        more={<PaintButton variant="outline" onClick={onLater}>Not now</PaintButton>}
      >
        {(errors) => <TickBox label="I agree to the terms and the privacy notice" checked={agreed} error={agreed ? undefined : errors.terms} onChange={setAgreed} />}
      </Form>
    </section>
  )
}
