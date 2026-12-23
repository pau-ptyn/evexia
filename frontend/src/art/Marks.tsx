import { memo } from 'react'
import { C } from './palette'
import { Fill, Line } from './Paint'
import { dab } from './paths'
import { STATE_WORDS, type DayState } from './friezeLayout'

export interface DayMarkProps {
  state: DayState
  /** Only for rest days: a day that has not come yet is an outline. */
  future?: boolean
  /** Changes the wobble, so marks next to each other differ. The day number works well. */
  seed?: number
  width?: number
  /** Text for screen readers. The default is the state. Use null when the text is already there. */
  label?: string | null
  className?: string
}

const TWIG = 'q0,-6 6,-6q0,5 -6,6Z'

export const DayMark = memo(function DayMark({ state, future, seed = 3, width = 30, label = STATE_WORDS[state], className }: DayMarkProps) {
  const shape = dab(1, 1, 28, 8, 2, seed, 7)
  const leaves = `M11,7${TWIG}M16,6q5,4 9,1q-4,-4 -9,-1Z`
  return (
    <svg className={className} width={width} height={width / 3} viewBox="0 0 30 10" style={{ display: 'block', marginInline: 'auto' }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {state === 'done' && (
        <>
          <Fill d={shape} fill={C.sea} />
          <Line d="M6,4H21" stroke={C.seaL} strokeWidth={1.4} />
        </>
      )}
      {state === 'missed' && (
        <>
          <Fill d={shape} fill="#A9BFC2" />
          <Fill d="M7,2l5,2l-2,4l-4,-2ZM17,4l5,-1l1,4l-5,1Z" fill={C.plaster} />
          <Line d={shape} stroke="#6F8A90" strokeWidth={0.8} />
        </>
      )}
      {state === 'today' && (
        <>
          <Fill d={shape} fill={C.plasterHi} />
          <Fill d="M3,1.6H17l-3,2l4,2l-3,3H4C1,8 1,3 3,1.6Z" fill={C.sea} />
          <Line d={shape} stroke={C.sin} strokeWidth={1.2} />
        </>
      )}
      {state === 'rest' &&
        (future ? (
          <Line d={`M6,7Q15,7 24,3${leaves}`} stroke={C.leaf} strokeWidth={1} />
        ) : (
          <>
            <Line d="M6,7Q15,7 24,3" stroke={C.leaf} strokeWidth={1.5} />
            <Fill d={leaves} fill={C.leaf} />
          </>
        ))}
      {state === 'upcoming' && <Line d={shape} stroke={C.sin} strokeWidth={1.2} />}
      {state === 'expected' && <Line d={shape} stroke={C.sin} strokeWidth={1.1} strokeDasharray="3 2.6" />}
    </svg>
  )
})

export interface CameraDrawingProps {
  size?: number
  label?: string
  className?: string
}

const SPIRAL = 'M28,29c1.4,-2 4.2,-.6 3.8,1.8c-.5,3.6 -5.4,4.2 -7.4,1.2c-2.4,-4 .6,-8.6 5,-8.6c3.6,0 6,2.2 6.8,5'

/** Camera with a running-spiral lens. */
export const CameraDrawing = memo(function CameraDrawing({ size = 56, label, className }: CameraDrawingProps) {
  return (
    <svg className={className} width={size} height={(size * 50) / 56} viewBox="0 0 56 50" style={{ display: 'block', flex: 'none' }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <Fill
        d="M6,13C11,11.6 15,12.2 17.4,11.6C19,9 19.6,6 21.4,4.6C26,3.6 31,3.6 35,4.7C36.8,6 37.4,9.4 39,11.6C43,12.2 47,11.8 50.4,13C53.4,14.6 53,19 53.2,29C53,39 53.4,43.4 50.6,45.4C42,47.2 14,47 5.6,45.6C2.6,43.6 3,38 2.9,29C3,20 2.6,15 6,13Z"
        fill={C.ink}
      />
      <circle cx={28} cy={29} r={13} fill={C.plasterHi} />
      <circle cx={28} cy={29} r={10.5} fill={C.sea} />
      <Line d={SPIRAL} stroke={C.plasterHi} strokeWidth={2} />
      <Fill d="M44,17.5l4.6,.4l-.4,3l-4.4,-.4Z" fill={C.ochre} />
    </svg>
  )
})

export type NavIconName = 'today' | 'calendar' | 'progress' | 'settings' | 'back' | 'close' | 'add' | 'search'

export interface NavIconProps {
  name: NavIconName
  size?: number
  /** Only when no text is next to the icon. */
  label?: string
  className?: string
}

/** Line drawings in the current text colour. */
export const NavIcon = memo(function NavIcon({ name, size = 32, label, className }: NavIconProps) {
  const line = { stroke: 'currentColor', strokeWidth: 2.2 }
  const ink = 'currentColor'
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 32 32" style={{ display: 'block', flex: 'none' }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {name === 'today' && <Line d="M3,20H29M8,20A8,8 0 0 1 24,20M16,8V4M7,11L4.5,8.5M25,11L27.5,8.5M7,25H25" {...line} />}
      {name === 'calendar' && (
        <>
          <Line d="M3,7H29M3,25H29" {...line} />
          <Fill d="M5,11h5.4v10H5Z" fill={ink} />
          <Line d="M14,12h4.6v8H14ZM23,12h4.6v8H23Z" stroke={ink} strokeWidth={1.8} />
        </>
      )}
      {name === 'progress' && (
        <>
          <Line d="M8,28C10,20 13,12 24,5" {...line} />
          <Fill d="M11,20C4,20 2,15 3,11C8,11 12,14 11,20ZM14,15.5C20,20 26,18 29,14C24,10 17,10 14,15.5Z" fill={ink} />
        </>
      )}
      {name === 'settings' && (
        <>
          <Line d="M9,27V17M16,27V11M23,27V19" {...line} />
          <Fill d="M6.5,17C5.5,12 7.5,9 9,5.5C10.6,9 12.6,12 11.5,17ZM13.6,11C12.8,8 14.6,5.5 16,3C17.5,5.5 19.2,8 18.4,11ZM20.5,19C19.5,14 21.6,11 23,8C24.6,11 26.5,14 25.5,19Z" fill={ink} />
        </>
      )}
      {name === 'back' && <Line d="M20,7C16,10.5 13,13.5 11,16C13.6,18.5 16.6,21.5 20.2,24.5" stroke={ink} strokeWidth={2.6} />}
      {name === 'close' && <Line d="M8,8.5C13,12.5 19,19 24,24M24,8C19,13 13,18.5 8,24.5" stroke={ink} strokeWidth={2.6} />}
      {name === 'add' && <Line d="M16,6C16.3,12 15.8,20 16,26M6,16C12,15.7 20,16.3 26,16" stroke={ink} strokeWidth={2.6} />}
      {name === 'search' && <Line d="M13.5,5C19,5 22,9 22,13.5C22,18.5 18,22 13.3,22C8,22 5,18 5,13.5C5,8.5 9,5 13.5,5ZM20,20C22.5,22 25,24.5 27,27" {...line} />}
    </svg>
  )
})
