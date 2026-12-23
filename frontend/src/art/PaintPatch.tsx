import type { ComponentPropsWithRef } from 'react'
import { C } from './palette'
import { SurfaceContext, useSize, useSvgId } from './hooks'
import { Fill, Line } from './Paint'
import { dab, streaks } from './paths'

const TONES = {
  ochre: { fill: C.ochre, wobble: 3, light: '#F0C063', dark: '#CF902A' },
  off: { fill: C.plasterLo, wobble: 3 },
  outline: { fill: C.plasterHi, wobble: 3, stroke: C.sea, line: 1.8 },
  outlineSea: { fill: '#1A4C69', wobble: 3, stroke: '#CFE2E3', line: 1.8 },
  light: { fill: C.plasterHi, wobble: 3, light: C.plaster },
  check: { fill: '#EBCB86', wobble: 6, light: '#F5DFAE' },
  day: { fill: '#EDCB83', wobble: 3, stroke: C.ochreD, line: 1.6 },
  field: { fill: '#F4F7F2', wobble: 2, stroke: C.sea, line: 1.6 },
  error: { fill: '#F4F7F2', wobble: 2, stroke: C.sin, line: 2.4 },
} as const

export type PatchTone = keyof typeof TONES

export interface PaintPatchProps {
  tone: PatchTone
  seed?: number
}

/** Painted shape that fills its parent, behind the content. The parent needs position: relative. */
export function PaintPatch({ tone, seed = 71 }: PaintPatchProps) {
  const id = useSvgId()
  const [ref, { width: w, height: h }] = useSize<HTMLSpanElement>(124, 48)
  const look: { fill: string; wobble: number; stroke?: string; line?: number; light?: string; dark?: string } = TONES[tone]
  const shape = dab(1, 1, w - 2, h - 2, look.wobble, seed, 24)
  const count = Math.round(Math.max(w / 14, (w * h) / 1260))
  return (
    <span ref={ref} aria-hidden="true" className="art-patch">
      <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ display: 'block' }}>
        <Fill d={shape} fill={look.fill} stroke={look.stroke} strokeWidth={look.line} />
        {look.light && (
          <>
            <clipPath id={id}>
              <path d={shape} />
            </clipPath>
            <g clipPath={`url(#${id})`}>
              <Line d={streaks(4, 3, w - 8, h - 6, count, seed + 1, 30, 110)} stroke={look.light} strokeWidth={5} opacity={0.6} />
              {look.dark && <Line d={streaks(4, 3, w - 8, h - 6, Math.round(w / 20), seed + 2, 30, 90)} stroke={look.dark} strokeWidth={3} opacity={0.35} />}
            </g>
          </>
        )}
      </svg>
    </span>
  )
}

export type PaintPanelProps = ComponentPropsWithRef<'div'> & {
  /** 'check' marks something the person must look at. 'light' is for plain messages. */
  tone?: 'light' | 'check' | 'day'
  seed?: number
}

/** A box with a painted background, for messages and marked rows. Text in it is always dark. */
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
