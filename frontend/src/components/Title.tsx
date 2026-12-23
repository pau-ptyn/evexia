import { useEffect, useRef, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { NavIcon } from '../art'

interface TitleProps {
  children: string
  /** Where "back" goes when there is no earlier page in this visit. */
  back?: string
  backLabel?: string
  /** Shown at the right, such as the settings link. */
  tools?: ReactNode
  note?: ReactNode
}

/** The page heading. It takes focus when the page opens, so screen readers say where you are. */
export function Title({ children, back, backLabel = 'Back', tools, note }: TitleProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  const navigate = useNavigate()
  const { key } = useLocation()
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    document.title = children === 'Evexia' ? children : `${children} | Evexia`
  }, [children])
  return (
    <header className="title">
      {back && (
        <button type="button" className="icon-button" aria-label={backLabel} onClick={() => (key === 'default' ? navigate(back) : navigate(-1))}>
          <NavIcon name="back" size={30} />
        </button>
      )}
      <div className="title-text">
        <h1 ref={heading} tabIndex={-1}>
          {children}
        </h1>
        {note && <p className="soft">{note}</p>}
      </div>
      {tools}
    </header>
  )
}
