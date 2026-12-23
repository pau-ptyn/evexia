import { useSurface, useSvgId, type Surface } from './hooks'
import { LOGO_PATHS, type LogoVariant } from './logoPaths'
import { C } from './palette'
import { dab } from './paths'

function Mark({ variant, sea, id }: { variant: LogoVariant; sea: boolean; id: string }) {
  const main = sea ? '#F2F7F4' : C.sea
  const [one, two, three] = LOGO_PATHS[variant]
  if (variant === 'a') {
    return (
      <>
        <path d={one} fill={main} />
        <path d={two} fill={C.ochre} />
      </>
    )
  }
  if (variant === 'c') {
    return (
      <>
        <path d={one} fill={main} />
        <path d={two} fill={C.ochre} />
      </>
    )
  }
  const limbs = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const bare = sea ? '#E9B9A6' : C.sin
  const under = sea ? C.sea : C.plasterHi
  return (
    <>
      <path d={one} stroke={bare} strokeWidth={10} {...limbs} />
      <path d={two} fill={under} stroke={bare} strokeWidth={2.4} />
      <path d={one} stroke={under} strokeWidth={5.2} {...limbs} />
      <clipPath id={id}>
        <path d={three} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <path d={one} stroke={main} strokeWidth={10} {...limbs} />
        <path d={two} fill={C.ochre} stroke={C.ochre} strokeWidth={2.4} />
      </g>
    </>
  )
}

export interface LogoProps {
  /** 'a' wave person, 'b' half painted lunge, 'c' brush-stroke swallow (default). */
  variant?: LogoVariant
  /** Height of the mark in px. The name is sized to fit. */
  size?: number
  withName?: boolean
  /** Draw the mark on a sea-blue app icon. */
  icon?: 'square' | 'round'
  on?: Surface
  className?: string
}

export function Logo({ variant = 'c', size = 32, withName, icon, on, className = '' }: LogoProps) {
  const id = useSvgId()
  const sea = useSurface(on) === 'sea'
  return (
    <span className={`art-logo ${className}`} style={{ gap: size * 0.28, fontSize: size * 0.75, color: sea ? '#F2F7F4' : C.sea }}>
      <svg width={size} height={size} viewBox="0 0 64 64" style={{ display: 'block', flex: 'none' }} {...(withName ? { 'aria-hidden': true } : { role: 'img', 'aria-label': 'Evexia' })}>
        {icon === 'square' && <path d={dab(0.5, 0.5, 63, 63, 1.2, 12, 24)} fill={C.sea} />}
        {icon === 'round' && <circle cx={32} cy={32} r={32} fill={C.sea} />}
        <g transform={icon ? `translate(32,32) scale(${icon === 'round' ? 0.62 : 0.7}) translate(-32,-32)` : undefined}>
          <Mark variant={variant} sea={sea || Boolean(icon)} id={id} />
        </g>
      </svg>
      {withName && <span>Evexia</span>}
    </span>
  )
}

export interface WordmarkProps {
  /** Text size in px. */
  size?: number
  on?: Surface
  className?: string
}

/** Only the name, as in the top corner of the approved Today screen. */
export function Wordmark({ size = 18, on, className = '' }: WordmarkProps) {
  const sea = useSurface(on) === 'sea'
  return (
    <span className={`art-logo ${className}`} style={{ fontSize: size, color: sea ? '#F2F7F4' : C.sea }}>
      Evexia
    </span>
  )
}
