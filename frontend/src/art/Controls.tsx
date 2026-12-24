import { useId, type ComponentPropsWithRef, type MouseEvent, type ReactNode } from 'react'
import { useSurface, type Surface } from './hooks'
import { NavIcon, type NavIconName } from './Marks'
import { PaintPatch } from './PaintPatch'

export type PaintButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: 'main' | 'outline' | 'quiet'
  size?: 'normal' | 'big'
  /** Shows that work is going on and ignores presses. Focus stays on the button. */
  busy?: boolean
  busyLabel?: string
  /** Drawing at the left, such as <CameraDrawing />. */
  drawing?: ReactNode
  /** Use the full width. */
  full?: boolean
  /** Background behind the button. Worked out from Wall and Sea when left out. */
  on?: Surface
  seed?: number
}

export function PaintButton({
  variant = 'main', size = 'normal', busy = false, busyLabel = 'Please wait', drawing, full, on, seed, type = 'button', disabled, className = '', children, onClick, ...rest
}: PaintButtonProps) {
  const sea = useSurface(on) === 'sea'
  const off = disabled || busy
  const press = (e: MouseEvent<HTMLButtonElement>) => {
    if (busy) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    onClick?.(e)
  }
  const tone = off ? 'off' : variant === 'main' ? 'ochre' : sea ? 'outlineSea' : 'outline'
  const classes = [
    'art-button',
    `art-button-${variant}`,
    `art-button-${size}`,
    full && 'is-full',
    off && 'is-off',
    sea && (variant === 'quiet' || (variant === 'outline' && !off)) && 'is-light',
    className,
  ]
  return (
    <button {...rest} type={type} disabled={disabled} aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={press} className={classes.filter(Boolean).join(' ')}>
      {variant !== 'quiet' && <PaintPatch tone={tone} seed={seed ?? (size === 'big' ? 81 : 71)} />}
      {drawing && <span className="art-button-drawing">{drawing}</span>}
      <span className="art-button-text">{busy ? busyLabel : children}</span>
    </button>
  )
}

interface FieldText {
  label: string
  /** Keep the label for screen readers only. */
  hideLabel?: boolean
  help?: ReactNode
  /** Tells what is wrong and how to fix it. */
  error?: ReactNode
  /** Short text after the input, such as "kg". */
  unit?: string
  on?: Surface
}

type FieldElement =
  | ({ as?: 'input' } & ComponentPropsWithRef<'input'>)
  | ({ as: 'select' } & ComponentPropsWithRef<'select'>)
  | ({ as: 'textarea' } & ComponentPropsWithRef<'textarea'>)

/** className goes to the outer box, everything else to the input. */
export type PaintFieldProps = FieldText & FieldElement

export function PaintField({ label, hideLabel, help, error, unit, on, className = '', ...rest }: PaintFieldProps) {
  const auto = useId()
  const sea = useSurface(on) === 'sea'
  const id = rest.id ?? auto
  const about = [rest['aria-describedby'], unit && `${id}-unit`, help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  const wrong = Boolean(error) || rest['aria-invalid'] === true
  const shared = { id, 'aria-describedby': about, 'aria-invalid': wrong || undefined }
  let input: ReactNode
  if (rest.as === 'select') {
    const { as: _, ...props } = rest
    input = <select {...props} {...shared} />
  } else if (rest.as === 'textarea') {
    const { as: _, ...props } = rest
    input = <textarea rows={3} {...props} {...shared} />
  } else {
    const { as: _, ...props } = rest
    input = <input {...props} {...shared} />
  }
  return (
    <div className={`art-field ${sea ? 'is-light' : ''} ${className}`}>
      <label htmlFor={id} className={hideLabel ? 'visually-hidden' : undefined}>
        {label}
      </label>
      <div className="art-field-box">
        <PaintPatch tone={wrong ? 'error' : 'field'} seed={60} />
        {input}
        {unit && <span id={`${id}-unit`}>{unit}</span>}
      </div>
      {help && <p id={`${id}-help`} className="art-help">{help}</p>}
      {error && <p id={`${id}-error`} className="art-error">{error}</p>}
    </div>
  )
}

export type PaintChoiceProps = Omit<ComponentPropsWithRef<'input'>, 'type'> & {
  type?: 'radio' | 'checkbox'
  label: ReactNode
  help?: ReactNode
  drawing?: ReactNode
}

/** Radio or checkbox on a sewn patch. Put radios of one question in a fieldset. */
export function PaintChoice({ type = 'radio', label, help, drawing, className = '', ...rest }: PaintChoiceProps) {
  const id = useId()
  const radio = type === 'radio'
  return (
    <label className={`art-choice ${rest.disabled ? 'is-off' : ''} ${className}`}>
      <input {...rest} type={type} aria-labelledby={`${id}-label`} aria-describedby={[help && `${id}-help`, rest['aria-describedby']].filter(Boolean).join(' ') || undefined} />
      <span className="art-choice-plain"><PaintPatch tone="outline" seed={64} /></span>
      <span className="art-choice-chosen"><PaintPatch tone="day" seed={64} /></span>
      <span aria-hidden="true" className={`art-tick art-tick-${type}`}>
        <svg width="26" height="26" viewBox="0 0 26 26">
          {radio ? <circle cx={13} cy={13} r={9.8} /> : <path d="M4 4C10 3 17 3.2 22 4C23 10 22.8 17 22 22C16 23 9 22.8 4 22C3 16 3.2 9 4 4Z" />}
          <path className="art-tick-paint" d={radio ? 'M8.5 10H17.5M7.6 13H18.4M8.5 16H17.5' : 'M7 13L11.5 18.5L19.5 7.5'} />
        </svg>
      </span>
      {drawing && <span className="art-button-drawing">{drawing}</span>}
      <span className="art-choice-text">
        <span id={`${id}-label`}>{label}</span>
        {help && <span id={`${id}-help`} className="art-help">{help}</span>}
      </span>
    </label>
  )
}

export interface NavTileProps {
  name: NavIconName
  children: ReactNode
  active?: boolean
}

/** Inside of a navigation link. The link itself needs aria-current="page" when active. */
export function NavTile({ name, children, active }: NavTileProps) {
  return (
    <span className={`art-navtile ${active ? 'is-active' : ''}`}>
      {active && <PaintPatch tone="light" seed={65} />}
      <NavIcon name={name} size={28} />
      <span>{children}</span>
    </span>
  )
}
