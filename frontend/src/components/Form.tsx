import { createContext, use, useId, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { PaintButton, PaintChoice, PaintField, PaintPatch, type PaintChoiceProps, type PaintFieldProps } from '../art'
import { serverErrors, type Errors } from '../lib/formErrors'
import { ErrorNote } from './Problem'
import { useFocusFirstError, useSlow } from './hooks'

interface FormProps {
  /** Return what is wrong for each field. Nothing is sent until this is empty. */
  check: () => Errors
  onSend: () => void
  fields: readonly string[]
  error: unknown
  busy: boolean
  button: string
  busyLabel?: string
  children: (errors: Errors) => ReactNode
  /** More buttons next to the main one. */
  more?: ReactNode
  className?: string
}

export function Form({ check, onSend, fields, error, busy, button, busyLabel = 'Saving', children, more, className = '' }: FormProps) {
  const [own, setOwn] = useState<Errors>({})
  const [last, setLast] = useState(error)
  const server = serverErrors(error, fields)
  // A new answer from the server replaces what we found before sending.
  if (last !== error) {
    setLast(error)
    if (error) setOwn({})
  }
  const errors = Object.keys(own).length ? own : server.errors
  const form = useFocusFirstError(Object.keys(own).length ? own : (error as object | null))
  const slow = useSlow(busy)
  const send = (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const wrong = check()
    setOwn(wrong)
    if (!Object.keys(wrong).length) onSend()
  }
  return (
    <form ref={form} noValidate onSubmit={send} className={`form ${className}`}>
      {children(errors)}
      <ErrorNote error={busy ? null : server.rest} />
      <div className="form-buttons">
        <PaintButton type="submit" busy={busy} busyLabel={busyLabel}>{button}</PaintButton>
        {more}
      </div>
      <p role="status" className="soft form-slow">{slow ? 'Waking up the server. This can take about a minute.' : ''}</p>
    </form>
  )
}

/** The id of the message that a Question shows for its choices. */
const QuestionError = createContext<string | undefined>(undefined)

/** One answer inside a Question. The message of the question is read with it. */
export const Choice = (props: PaintChoiceProps) => <PaintChoice {...props} aria-describedby={use(QuestionError)} />

/** One box of a question that needs more than one, such as the year of a date. */
export function FieldPart(props: PaintFieldProps) {
  const error = use(QuestionError)
  return <PaintField {...props} aria-describedby={error} aria-invalid={error ? true : undefined} />
}

/** A group of choices that belong to one question. */
export function Question({ legend, help, error, children, row }: { legend: string; help?: ReactNode; error?: string; children: ReactNode; row?: boolean }) {
  const id = useId()
  return (
    <fieldset className="question" aria-describedby={help ? `${id}-help` : undefined} data-invalid={error ? true : undefined}>
      <legend>{legend}</legend>
      {help && <p id={`${id}-help`} className="art-help">{help}</p>}
      <div className={row ? 'choices is-row' : 'choices'}><QuestionError value={error ? `${id}-error` : undefined}>{children}</QuestionError></div>
      {error && <p id={`${id}-error`} className="art-error">{error}</p>}
    </fieldset>
  )
}

/** One box to agree or confirm. */
export function TickBox({ label, checked, error, onChange }: { label: string; checked: boolean; error?: string; onChange: (checked: boolean) => void }) {
  const id = useId()
  return (
    <div data-invalid={error ? true : undefined}>
      <PaintChoice type="checkbox" label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} aria-invalid={error ? true : undefined} aria-describedby={error ? id : undefined} />
      {error && <p id={id} className="art-error">{error}</p>}
    </div>
  )
}

/** Password with a button to look at it, because long passwords are easy to mistype on a phone. */
export function PasswordField({ label = 'Password', ...rest }: Omit<ComponentProps<'input'>, 'type'> & { label?: string; help?: ReactNode; error?: ReactNode }) {
  const [shown, setShown] = useState(false)
  return (
    <div className="password">
      <PaintField {...rest} label={label} type={shown ? 'text' : 'password'} autoCapitalize="none" spellCheck={false} />
      <button type="button" className="password-look" aria-label={`${shown ? 'Hide' : 'Show'} ${label.toLowerCase()}`} onClick={() => setShown(!shown)}>
        {shown ? 'Hide' : 'Show'}
      </button>
    </div>
  )
}

/** The sewn highlight used behind the chosen row of a list. */
export const Chosen = () => <PaintPatch tone="day" seed={64} />
