import type { ReactNode } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { ApiError, isSignedOut } from '../api/client'
import { Figure, LoadingScreen, PaintButton, PaintPanel } from '../art'
import { useSlow } from './hooks'
import { Title } from './Title'

const SOMETHING = 'Something went wrong. Please try again.'
const textOf = (e: unknown) => (e instanceof ApiError ? e.message : SOMETHING)

/** What went wrong with a request, next to the button that sent it. The sample account gets a calm note instead. */
export function ErrorNote({ error, children }: { error: unknown; children?: ReactNode }) {
  if (!error || isSignedOut(error)) return null
  const sample = error instanceof ApiError && error.code === 'demo_read_only'
  return (
    <PaintPanel tone={sample ? 'light' : 'check'} role={sample ? 'status' : 'alert'} className="note">
      <p>{textOf(error)}</p>
      {children}
    </PaintPanel>
  )
}

export function Waiting({ message }: { message?: string }) {
  return <LoadingScreen message={message} slow={useSlow(true)} />
}

type Query = Pick<UseQueryResult, 'isPending' | 'isFetching' | 'error'> & { refetch: () => unknown }

/** Fills the page while the data is not here: still loading, or failed with a way to try again. */
export function NotReady({ of }: { of: Query[] }) {
  const failed = of.find((q) => q.error && !q.isFetching)
  if (!failed || isSignedOut(failed.error)) return <Waiting />
  return (
    <div className="center-page">
      <Figure pose="rest" mode="outline" size={150} />
      <div>
        <Title>This page did not load</Title>
        <p role="alert">{textOf(failed.error)}</p>
      </div>
      <PaintButton onClick={() => of.forEach((q) => q.error && q.refetch())}>Try again</PaintButton>
    </div>
  )
}
