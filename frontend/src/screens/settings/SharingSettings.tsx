import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, post } from '../../api/client'
import { useTelegram } from '../../api/queries'
import type { Access, TelegramStatus, User } from '../../api/types'
import { PaintButton } from '../../art'
import { focusTitle } from '../../components/hooks'
import { ErrorNote } from '../../components/Problem'
import { CONSENT_FACTS, useConsent } from '../../lib/consent'

export function PhotoSettings({ user }: { user: User }) {
  const consent = useConsent()
  return (
    <>
      <p role="status">Reading food from photos and text is <b>{user.ai_consent ? 'on' : 'off'}</b>.</p>
      <ul className="facts">{CONSENT_FACTS.map((f) => <li key={f}>{f}</li>)}</ul>
      <p>When it is off, you can still search for foods by hand.</p>
      <ErrorNote error={consent.error} />
      <div className="form-buttons">
        <PaintButton variant={user.ai_consent ? 'outline' : 'main'} busy={consent.isPending} onClick={() => consent.mutate(!user.ai_consent)}>{user.ai_consent ? 'Turn off' : 'Turn on'}</PaintButton>
      </div>
    </>
  )
}

/** The link takes the place of the button that was pressed. */
const takeFocus = (link: HTMLAnchorElement | null) => link?.focus()

export function TelegramSettings({ access }: { access: Access }) {
  const client = useQueryClient()
  const status = useTelegram()
  const link = useMutation({ mutationFn: () => post<{ url: string; expires_at: string }>('/telegram/link') })
  const unlink = useMutation({
    mutationFn: () => api('/telegram', { method: 'DELETE' }),
    onSuccess: () => {
      link.reset()
      client.setQueryData<TelegramStatus>(['telegram'], (s) => s && { ...s, linked: false })
      focusTitle()
    },
  })
  if (status.error && !status.data) {
    return (
      <>
        <ErrorNote error={status.error} />
        <PaintButton variant="quiet" onClick={() => status.refetch()}>Try again</PaintButton>
      </>
    )
  }
  if (!status.data) return <p role="status">Checking Telegram</p>
  if (!status.data.available) return <p>Telegram messages are not set up for Evexia yet. Your weekly report is on the Progress page.</p>
  const report = [access.food_log && 'food', access.plan && 'exercise', access.weight && 'your average weight'].filter(Boolean).join(', ')
  return (
    <>
      <p role="status">Telegram is <b>{status.data.linked ? 'linked' : 'not linked'}</b>.</p>
      <p>When it is linked, Evexia sends you:</p>
      <ul className="facts">
        {access.plan && <li>The exercise of the day, each morning</li>}
        {access.food_log && <li>A reminder at night, only if you added no food that day</li>}
        {report && <li>A weekly report, just after midnight on Monday, with {report}</li>}
      </ul>
      <p>Anyone who can open your Telegram can read these messages.</p>
      <ErrorNote error={link.error ?? unlink.error} />
      {status.data.linked ? (
        <div className="form-buttons"><PaintButton variant="outline" busy={unlink.isPending} onClick={() => unlink.mutate()}>Unlink Telegram</PaintButton></div>
      ) : link.data ? (
        <>
          <p><a ref={takeFocus} href={link.data.url} target="_blank" rel="noreferrer" className="big-link">Open Telegram and press Start</a></p>
          <p className="soft">This link works once, for 15 minutes.</p>
          <div className="form-buttons"><PaintButton variant="outline" busy={status.isFetching} busyLabel="Checking" onClick={() => status.refetch().then((s) => s.data?.linked && focusTitle())}>I pressed Start</PaintButton></div>
        </>
      ) : (
        <div className="form-buttons"><PaintButton busy={link.isPending} onClick={() => link.mutate()}>Link Telegram</PaintButton></div>
      )}
    </>
  )
}
