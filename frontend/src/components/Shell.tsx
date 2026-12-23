import type { ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { Logo, NavIcon, NavTile, Sea, Wall, type NavIconName } from '../art'
import { LOGO } from '../lib/brand'
import { useOnline } from './hooks'

const PLACES: { to: string; name: NavIconName; label: string }[] = [
  { to: '/', name: 'today', label: 'Today' },
  { to: '/calendar', name: 'calendar', label: 'Calendar' },
  { to: '/progress', name: 'progress', label: 'Progress' },
]

function Nav() {
  const { pathname } = useLocation()
  return (
    <Sea className="nav" seed={44}>
      <Link to="/" className="nav-logo" aria-label="Evexia, today">
        <Logo variant={LOGO} size={52} />
        <span aria-hidden="true">Evexia</span>
      </Link>
      <nav aria-label="Main">
        {PLACES.map(({ to, name, label }) => (
          <NavLink key={to} to={to} end>
            <NavTile name={name} active={pathname === to}>{label}</NavTile>
          </NavLink>
        ))}
      </nav>
    </Sea>
  )
}

export function OfflineBar() {
  const online = useOnline()
  return (
    <div role="status">
      {!online && <p className="offline">You are offline. What you see may be old, and changes cannot be saved yet.</p>}
    </div>
  )
}

/** Every signed-in page. `flow` pages have a back button, so phones hide the main navigation there. One section of Settings is such a page too. */
export function Shell({ flow: always, children }: { flow?: boolean; children?: ReactNode }) {
  const { pathname } = useLocation()
  const flow = always || pathname.startsWith('/settings/')
  return (
    <Wall className={`shell ${flow ? 'is-flow' : ''}`}>
      <Nav />
      <main>
        <OfflineBar />
        {children ?? <Outlet />}
      </main>
    </Wall>
  )
}

export const SettingsLink = () => (
  <Link to="/settings" className="icon-button settings-link" aria-label="Settings">
    <NavIcon name="settings" size={30} />
  </Link>
)

/** Pages for people who are not signed in: a painted side on wide screens, the form on the wall. */
export function Outside({ art, children }: { art: ReactNode; children: ReactNode }) {
  return (
    <Wall className="outside">
      <OfflineBar />
      <div className="outside-top">
        <Link to="/welcome" className="outside-logo">
          <Logo variant={LOGO} size={34} withName />
        </Link>
      </div>
      <Sea className="outside-art" seed={46}>
        <Link to="/welcome" className="outside-logo">
          <Logo variant={LOGO} size={44} withName />
        </Link>
        {art}
      </Sea>
      <main className="outside-form">{children}</main>
    </Wall>
  )
}
