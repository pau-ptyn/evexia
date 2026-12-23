import { PaintButton } from '../art'
import { CONSENT_FACTS, useConsent } from '../lib/consent'
import { focusTitle } from './hooks'
import { ErrorNote } from './Problem'

/** Asked once, before the first photo or typed meal. */
export function ConsentQuestion({ onByHand }: { onByHand: () => void }) {
  const consent = useConsent()
  return (
    <div className="narrow stack">
      <h2>Is it okay to send your food to Google?</h2>
      <ul className="facts">{CONSENT_FACTS.map((f) => <li key={f}>{f}</li>)}</ul>
      <p className="soft">You can change this at any time in Settings.</p>
      <ErrorNote error={consent.error} />
      <div className="form-buttons">
        <PaintButton busy={consent.isPending} onClick={() => consent.mutateAsync(true).then(focusTitle, () => {})}>Yes, I agree</PaintButton>
        <PaintButton variant="outline" onClick={onByHand}>No, choose food by hand</PaintButton>
      </div>
    </div>
  )
}
