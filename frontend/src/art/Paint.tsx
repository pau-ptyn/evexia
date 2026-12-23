import type { SVGProps } from 'react'
import { C, type Thread } from './palette'
import type { Crosses, Laid } from './stitch'

type PathProps = SVGProps<SVGPathElement> & { d: string }

/** Filled shape. */
export function Fill(props: PathProps) {
  return <path {...props} />
}

/** Round line. */
export function Line(props: PathProps) {
  return <path fill="none" strokeLinecap="round" strokeLinejoin="round" {...props} />
}

interface SatinProps {
  laid: Laid
  colour: Thread
  /** Thickness of a thread. */
  thread?: number
  /** Colour of the split stitch around the shape, or null for none. */
  edge?: string | null
  edgeWidth?: number
}

/** A shape filled with laid threads and outlined in split stitch. */
export function Satin({ laid, colour, thread = 1.2, edge = C.ink, edgeWidth = 1 }: SatinProps) {
  return (
    <>
      <path d={laid.shape} fill={colour[1]} />
      <path d={laid.dark} stroke={colour[0]} strokeWidth={thread} fill="none" />
      <path d={laid.light} stroke={colour[2]} strokeWidth={thread} fill="none" />
      {edge && <path d={laid.shape} fill="none" stroke={edge} strokeWidth={edgeWidth} strokeDasharray="4.2 .5" strokeLinejoin="round" />}
    </>
  )
}

/** Uneven lengths, so a long row of threads does not look printed. */
const DARK = '1.3 3.1 1.1 4.7 1.4 1.9 1.2 6.3 1.3 2.6'
const LIGHT = '0 2 1.2 5.1 1.4 2.3 1.1 3.9 1.3 6.1 1.2 1.7'

/** A band of short threads laid across a line, such as a ribbon, a rim or grass. */
export function Band({ d, colour, width }: { d: string; colour: Thread; width: number }) {
  return (
    <>
      <path d={d} fill="none" stroke={colour[1]} strokeWidth={width} />
      <path d={d} fill="none" stroke={colour[0]} strokeWidth={width} strokeDasharray={DARK} />
      <path d={d} fill="none" stroke={colour[2]} strokeWidth={width} strokeDasharray={LIGHT} />
    </>
  )
}

export function CrossStitch({ crosses, colour, cell }: { crosses: Crosses; colour: Thread; cell: number }) {
  const thread = cell * 0.33
  return (
    <>
      {crosses.dots && <Line d={crosses.dots} stroke={C.inkSoft} strokeWidth={cell * 0.4} opacity={0.75} />}
      {crosses.under && <Line d={crosses.under} stroke={colour[0]} strokeWidth={thread} />}
      {crosses.over && <Line d={crosses.over} stroke={colour[1]} strokeWidth={thread} />}
    </>
  )
}

/** The needle with its thread. The point is at 0,0 and the needle lies to the right and up. */
export function Needle({ thread, turn = -38, scale = 1 }: { thread: string; turn?: number; scale?: number }) {
  return (
    <g transform={`rotate(${turn}) scale(${scale})`}>
      <Line d="M34 0C42 -4 45 -14 38 -21S22 -22 24 -13S40 -3 50 -5S60 -9 64 -14" stroke={thread} strokeWidth={1.6} />
      <path d="M0 0L14 -1.6L34 -2.2Q39 0 34 2.2L14 1.6Z" fill="#8794A3" stroke="#3E4A59" strokeWidth={0.8} />
      <Line d="M31 0h5" stroke="#2A3441" strokeWidth={1.3} />
      <Line d="M7 -.5L26 -1" stroke="#F4F7FA" strokeWidth={0.8} />
    </g>
  )
}
