import type { SVGProps } from 'react'

type PathProps = SVGProps<SVGPathElement> & { d: string }

/** Filled shape. */
export function Fill(props: PathProps) {
  return <path {...props} />
}

/** Round brush line. */
export function Line(props: PathProps) {
  return <path fill="none" strokeLinecap="round" strokeLinejoin="round" {...props} />
}
