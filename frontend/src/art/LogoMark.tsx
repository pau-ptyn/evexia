import { useSurface, type Surface } from './hooks'
import large from './logo/logo.svg'
import small from './logo/logo-small.svg'
import { PaintPatch } from './PaintPatch'

/** There is one logo now, so this is not used. It stays until the screens stop passing a variant. */
export type LogoVariant = string

export interface LogoProps {
  /** Not used: there is one logo, the long jumper. */
  variant?: LogoVariant
  /** Height of the mark in px. The name is sized to fit. */
  size?: number
  withName?: boolean
  /** Draw the mark on the clay ground of the app icon. */
  icon?: 'square' | 'round'
  on?: Surface
  className?: string
}

/** The long jumper with the stone weights. On navy or red cloth it stands on a small linen patch. */
export function Logo({ size = 32, withName, icon, on, className = '' }: LogoProps) {
  const sea = useSurface(on) === 'sea'
  const inside = icon === 'round' ? 0.7 : icon || sea ? 0.8 : 1
  return (
    <span className={`art-logo ${sea ? 'is-light' : ''} ${className}`} style={{ gap: size * 0.28, fontSize: size * 0.75 }}>
      <span className={`art-logo-mark ${icon ? `art-logo-${icon}` : ''}`} style={{ width: size, height: size }}>
        {sea && !icon && <PaintPatch tone="linen" seed={12} />}
        <img src={size * inside < 40 ? small : large} width={size * inside} height={size * inside} alt={withName ? '' : 'Evexia'} />
      </span>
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
    <span className={`art-logo art-wordmark ${sea ? 'is-light' : ''} ${className}`} style={{ fontSize: size }}>
      Evexia
    </span>
  )
}
