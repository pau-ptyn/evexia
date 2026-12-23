import { memo } from 'react'
import { FigureArt } from './FigureArt'
import { useSvgId } from './hooks'
import { Needle } from './Paint'
import { T } from './palette'
import { round, threadEdge } from './paths'
import { exerciseShape, halfWay, poseShape, type Hair, type Pose, type PoseShape } from './poses'

export type FigureMode = 'painted' | 'half' | 'faded' | 'outline'

export interface FigureProps {
  pose: Pose
  /** Id of an exercise: draws that movement instead of the general pose. */
  exercise?: string
  /** painted: fully stitched. half: stitched up to the needle. faded: stitches taken out. outline: running stitch only. */
  mode?: FigureMode
  /** Each pose has a usual hair style and dress. Set this to choose. */
  hair?: Hair
  /** Height in px of a standing person. Low poses use less space at the same scale. */
  size?: number
  /** Use the narrow drawing of push and core. */
  narrow?: boolean
  /** Text for screen readers. Without it the drawing is hidden from them. */
  label?: string
  className?: string
}

export const Figure = memo(function Figure({ pose, exercise, mode = 'painted', hair, size = 110, narrow, label, className }: FigureProps) {
  const id = useSvgId()
  const own = exerciseShape(exercise, pose)
  const shape: PoseShape = own !== pose ? own : narrow && (pose === 'push' || pose === 'core') ? `${pose}Narrow` : pose
  const { box, head } = poseShape(shape)
  const left = box.left - 2
  const top = box.top - 2
  const w = round(box.right - left + 2)
  const h = round(box.bottom - top + 2)
  const scale = size / 104
  const edge = round(halfWay(shape))
  return (
    <svg
      className={className}
      width={round(w * scale)}
      height={round(h * scale)}
      viewBox={`${round(left)} ${round(top)} ${w} ${h}`}
      style={{ display: 'block', maxWidth: '100%' }}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {(mode === 'outline' || mode === 'half') && <FigureArt shape={shape} hair={hair} look="plan" scale={scale} />}
      {mode === 'painted' && <FigureArt shape={shape} hair={hair} look="sewn" scale={scale} />}
      {mode === 'faded' && <FigureArt shape={shape} hair={hair} look="unpicked" scale={scale} />}
      {mode === 'half' && (
        <>
          <clipPath id={id}>
            <path d={threadEdge(h, 77, 0.6)} transform={`translate(${edge},${round(top)})`} />
          </clipPath>
          <g clipPath={`url(#${id})`}>
            <FigureArt shape={shape} hair={hair} look="sewn" scale={scale} />
          </g>
          <g transform={`translate(${edge},${round(Math.max(head[1] + 16, top + 40))})`}>
            <Needle thread={T.red[1]} scale={0.45} />
          </g>
        </>
      )}
    </svg>
  )
})
