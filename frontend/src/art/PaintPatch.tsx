import { memo, type ComponentPropsWithRef } from 'react'
import { C, T } from './palette'
import { SurfaceContext, useSize } from './hooks'
import { cached, line, patchShape, random, round } from './paths'
import { blanketTicks } from './stitch'

interface Tone {
  fill: string
  thread: string
  /** blanket: ticks around the edge, as on a felt patch. running: a dashed line. */
  stitch: 'blanket' | 'running'
  /** How far the running stitch is from the edge. */
  inset?: number
  width?: number
  /** Loose fibres and a shadow, for thick felt. */
  felt?: boolean
}

const TONES = {
  ochre: { fill: C.felt, thread: T.gold[2], stitch: 'blanket', felt: true },
  off: { fill: '#DFD3B8', thread: '#8D7C5B', stitch: 'running', inset: 3 },
  outline: { fill: '#F8F1E0', thread: T.blue[1], stitch: 'blanket', felt: true },
  outlineSea: { fill: '#1B2C51', thread: '#E9DFC8', stitch: 'running', width: 1.7 },
  light: { fill: C.plasterHi, thread: T.gold[0], stitch: 'running', inset: 3.5 },
  /** Behind the logo on dark cloth. */
  linen: { fill: C.plaster, thread: T.gold[1], stitch: 'running' },
  check: { fill: '#F5D68F', thread: T.red[1], stitch: 'blanket', felt: true },
  day: { fill: '#F5D68F', thread: T.red[1], stitch: 'blanket' },
  field: { fill: '#FFFAF0', thread: T.blue[1], stitch: 'running', width: 1.6 },
  error: { fill: '#FFFAF0', thread: T.red[0], stitch: 'running', width: 2.6 },
} as const satisfies Record<string, Tone>

export type PatchTone = keyof typeof TONES

export interface PaintPatchProps {
  tone: PatchTone
  seed?: number
}

const cut = cached((w: number, h: number, seed: number, inset: number, tick: number) => {
  const edge = patchShape(1.2, 1.2, w - 2.4, h - 3.4, Math.min(8, h / 5), 0.6, seed)
  const inner = inset ? line(patchShape(1.2 + inset, 1.2 + inset, w - 2.4 - inset * 2, h - 3.4 - inset * 2, Math.min(6, h / 6), 0.4, seed)) : ''
  return { edge: line(edge), inner, ticks: tick ? blanketTicks(edge, tick) : '' }
})

const fibres = cached((w: number, h: number, seed: number) => {
  const rr = random(seed)
  let d = ''
  for (let i = Math.min(320, Math.round((w * h) / 90)); i > 0; i--) {
    const a = rr(0, 6.28)
    d += `M${round(rr(7, w - 7))} ${round(rr(7, h - 8))}l${round(4 * Math.cos(a))} ${round(4 * Math.sin(a))}`
  }
  return d
})

/** Patch of cloth that fills its parent, behind the content. The parent needs position: relative. */
export const PaintPatch = memo(function PaintPatch({ tone, seed = 71 }: PaintPatchProps) {
  const [ref, { width: w, height: h }] = useSize<HTMLSpanElement>(124, 48)
  const { fill, thread, stitch, inset = 0, width = 1.5, felt }: Tone = TONES[tone]
  const small = h < 60 && w < 70
  const { edge, inner, ticks } = cut(w, h, seed, inset, stitch === 'blanket' ? (small ? 4 : 6) : 0)
  return (
    <span ref={ref} aria-hidden="true" className="art-patch">
      <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ display: 'block' }}>
        {felt && <path d={edge} transform="translate(.8,1.8)" fill="#3C2814" opacity={0.28} />}
        <path d={edge} fill={fill} />
        {felt && <path d={fibres(w, h, seed)} stroke={tone === 'ochre' ? '#FFF' : '#7A5A2C'} strokeWidth={0.8} opacity={0.1} />}
        <path d={inner || edge} fill="none" stroke={thread} strokeWidth={width} strokeLinecap="round" strokeDasharray={stitch === 'running' ? (tone === 'error' ? '6 2.6' : '5 3.6') : '5.8 1.7'} />
        {ticks && <path d={ticks} stroke={thread} strokeWidth={1.4} strokeLinecap="round" />}
      </svg>
    </span>
  )
})

export type PaintPanelProps = ComponentPropsWithRef<'div'> & {
  /** 'check' marks something the person must look at. 'light' is for plain messages. */
  tone?: 'light' | 'check' | 'day'
  seed?: number
}

/** A box with a sewn patch behind it, for messages and marked rows. Text in it is always dark. */
export function PaintPanel({ tone = 'light', seed = 55, className = '', children, ...rest }: PaintPanelProps) {
  return (
    <SurfaceContext value="wall">
      <div {...rest} className={`art-panel ${className}`}>
        <PaintPatch tone={tone} seed={seed} />
        {children}
      </div>
    </SurfaceContext>
  )
}
