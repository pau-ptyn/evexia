import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Figure, PaintButton, PaintChoice, PaintPanel } from '../art'
import { RecoveryContext, type ShowRecovery } from '../lib/recovery'
import { Outside } from './Shell'
import { Title } from './Title'

/** The code is kept in memory only, never in the address or in storage. */
export function RecoveryGate({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<string | null>(null)
  const navigate = useNavigate()
  const show: ShowRecovery = (code, next) => {
    setPending(code)
    if (next) navigate(next, { replace: true }) // waits behind the code
  }
  return <RecoveryContext value={show}>{pending ? <RecoveryCode code={pending} onSaved={() => setPending(null)} /> : children}</RecoveryContext>
}

function RecoveryCode({ code, onSaved }: { code: string; onSaved: () => void }) {
  const [saved, setSaved] = useState(false)
  const [missing, setMissing] = useState(false)
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied('yes')
    } catch {
      setCopied('no')
    }
  }
  return (
    <Outside art={<Figure pose="stretch" size={300} />}>
      <Title>Save your recovery code</Title>
      <p>If you forget your password, this code is the way back into your account. We show it only this one time, and it replaces any older code.</p>
      <PaintPanel tone="day" className="code">
        <p data-testid="recovery-code">{code}</p>
      </PaintPanel>
      <div className="form-buttons">
        <PaintButton variant="outline" onClick={copy}>Copy the code</PaintButton>
        <span role="status">{copied === 'yes' ? 'Copied' : copied === 'no' ? 'Copying did not work here. Please write the code down.' : ''}</span>
      </div>
      <p className="soft">Keep it somewhere safe, such as a password manager or on paper.</p>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          if (saved) onSaved()
          else setMissing(true)
        }}
      >
        <div data-invalid={missing && !saved}>
          <PaintChoice type="checkbox" label="I saved my recovery code" checked={saved} onChange={(e) => setSaved(e.target.checked)} aria-invalid={(missing && !saved) || undefined} />
          {missing && !saved && <p className="art-error" role="alert">Save the code first, then tick this box.</p>}
        </div>
        <div className="form-buttons">
          <PaintButton type="submit">Continue</PaintButton>
        </div>
      </form>
    </Outside>
  )
}
