import { memo } from 'react'
import { C } from './palette'
import { FigureArt } from './FigureArt'
import { useSvgId } from './hooks'
import { brushEdge, round, wornStrip } from './paths'
import { halfWay, poseShape, type Hair, type Pose, type PoseShape } from './poses'

export type FigureMode = 'painted' | 'half' | 'faded' | 'outline'

export interface FigureProps {
  pose: Pose
  mode?: FigureMode
  /** Each pose has a usual hair style. Set this to choose. */
  hair?: Hair
  /** Height in px of a standing person. Low poses use less space at the same scale. */
  size?: number
  /** Use the narrow drawing of push and core. */
  narrow?: boolean
  /** Text for screen readers. Without it the drawing is hidden from them. */
  label?: string
  className?: string
}

export const Figure = memo(function Figure({ pose, mode = 'painted', hair, size = 110, narrow, label, className }: FigureProps) {
  const id = useSvgId()
  const shape: PoseShape = narrow && (pose === 'push' || pose === 'core') ? `${pose}Narrow` : pose
  const { box } = poseShape(shape)
  const left = box.left - 6
  const top = box.top - 4
  const w = round(box.right - left + 5)
  const h = round(102 - top)
  const worn = wornStrip(0, w, h, 31, 12)
  return (
    <svg
      className={className}
      width={round((w * size) / 104)}
      height={round((h * size) / 104)}
      viewBox={`${round(left)} ${round(top)} ${w} ${h}`}
      style={{ display: 'block', maxWidth: '100%' }}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {(mode === 'outline' || mode === 'half') && <FigureArt shape={shape} hair={hair} paint={false} />}
      {mode === 'painted' && <FigureArt shape={shape} hair={hair} paint />}
      {mode === 'half' && (
        <>
          <clipPath id={id}>
            <path d={brushEdge(h, 77, 0.6)} transform={`translate(${round(halfWay(shape))},${round(top)})`} />
          </clipPath>
          <g clipPath={`url(#${id})`}>
            <FigureArt shape={shape} hair={hair} paint />
          </g>
        </>
      )}
      {mode === 'faded' && (
        <>
          <g opacity={0.45}>
            <FigureArt shape={shape} hair={hair} paint />
          </g>
          <path d={worn.chips} transform={`translate(${round(left)},${round(top)})`} fill={C.plaster} />
        </>
      )}
    </svg>
  )
})
