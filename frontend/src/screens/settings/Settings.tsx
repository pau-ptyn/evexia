import type { ReactNode } from 'react'
import { NavLink, useParams } from 'react-router'
import { useMe, useProfile, useTelegram } from '../../api/queries'
import type { Access, Profile, User } from '../../api/types'
import { NavIcon, PaintPanel } from '../../art'
import { useWide } from '../../components/hooks'
import { Chosen } from '../../components/Form'
import { NotReady } from '../../components/Problem'
import { Title } from '../../components/Title'
import { NO_ACCESS } from '../../lib/health'
import { useOwnerRequests } from '../../lib/rewards'
import { useStepsLine } from '../../lib/steps'
import { gramsText } from '../../lib/numbers'
import { NotFound } from '../NotFound'
import { PasswordSettings, YourData } from './AccountSettings'
import { ExerciseSettings, GoalSettings, HealthSettings } from './ProfileSettings'
import { RewardRequests } from './RewardRequests'
import { PhotoSettings, TelegramSettings } from './SharingSettings'
import { StepSettings } from './StepSettings'

interface Section {
  path: string
  name: string
  now: string
  page: ReactNode
}

const PLACE = { home: 'Home', home_equipment: 'Home with equipment', gym: 'Gym' }
const GOAL = { gain: 'Gain', lose: 'Lose', maintain: 'Keep my weight' }

function goalText(p: Profile) {
  return p.goal === 'maintain' ? GOAL.maintain : `${GOAL[p.goal]}, ${gramsText(p.goal_kg)} kg goal`
}

/** The short text under "Reward requests" in the list. Only the owner asks the server for it. */
function useRequestsLine(isOwner: boolean) {
  const { data } = useOwnerRequests(isOwner)
  if (!data) return 'Who asked for a reward'
  const waiting = data.filter((r) => r.status === 'asked').length
  return !waiting ? 'Nobody is waiting' : waiting === 1 ? '1 request waits for you' : `${waiting} requests wait for you`
}

/** Sections that do not fit the health answers are left out completely. */
function sectionsFor(user: User, profile: Profile | null, access: Access, telegram: string, steps: string, requests: string, wide: boolean): Section[] {
  const list: Section[] = []
  if (profile && access.weight) list.push({ path: 'goal', name: 'Goal and body', now: goalText(profile), page: <GoalSettings profile={profile} /> })
  if (profile && access.plan) list.push({ path: 'exercise', name: 'Exercise', now: `${PLACE[profile.place]}, ${profile.days_per_week} days a week`, page: <ExerciseSettings profile={profile} /> })
  if (access.activity) list.push({ path: 'steps', name: 'Steps', now: steps, page: <StepSettings user={user} /> })
  if (profile) list.push({ path: 'health', name: 'Health answers', now: 'What Evexia may show you', page: <HealthSettings profile={profile} access={access} /> })
  list.push({ path: 'telegram', name: 'Telegram', now: telegram, page: <TelegramSettings access={access} /> })
  if (access.food_log) list.push({ path: 'photos', name: 'Photo and text permission', now: user.ai_consent ? 'On' : 'Off', page: <PhotoSettings user={user} /> })
  if (user.is_owner) list.push({ path: 'requests', name: 'Reward requests', now: requests, page: <RewardRequests heading={wide ? 'h3' : 'h2'} /> })
  list.push({ path: 'password', name: 'Password', now: 'Change it and get a new recovery code', page: <PasswordSettings /> })
  list.push({ path: 'data', name: 'Your data', now: 'Download, log out or delete', page: <YourData user={user} heading={wide ? 'h3' : 'h2'} caloriesHidden={Boolean(profile) && !access.calories} stepsHidden={!access.activity} /> })
  return list
}

/** Phones show the list, then one section. Wide screens show both next to each other. */
export function Settings() {
  const { section } = useParams()
  const wide = useWide()
  const me = useMe()
  const page = useProfile()
  const telegram = useTelegram()
  const steps = useStepsLine()
  const requests = useRequestsLine(me.data?.is_owner === true)
  if (!me.data || !page.data) return <NotReady of={[page]} />
  const { profile } = page.data
  const access = profile ? page.data.access : NO_ACCESS
  const linked = !telegram.data ? 'Reminders and a weekly report' : !telegram.data.available ? 'Not set up yet' : telegram.data.linked ? 'Linked' : 'Not linked'
  const sections = sectionsFor(me.data, profile, access, linked, steps, requests, wide)
  const open = sections.find((s) => s.path === section) ?? (wide && !section ? sections[0] : undefined)
  if (section && !open) return section === 'goal' || section === 'exercise' || section === 'steps' || section === 'photos' ? <NotForYou message={page.data.message} /> : <NotFound />
  const both = wide || !section
  return (
    <div className="page settings">
      {both && <Title key="list" back="/" note={me.data.is_demo ? 'Sample account' : me.data.email}>Settings</Title>}
      {!both && open && <Title key={open.path} back="/settings" backLabel="Back to settings">{open.name}</Title>}
      <div className="settings-columns">
        {both && (
          <nav aria-label="Settings" className="settings-list">
            <ul>
              {sections.map((s) => (
                <li key={s.path}>
                  <NavLink to={`/settings/${s.path}`} replace={wide && Boolean(section)} aria-current={open === s ? 'page' : undefined}>
                    {open === s && <Chosen />}
                    <span><b>{s.name}</b><span className="soft">{s.now}</span></span>
                    <NavIcon name="back" size={20} className="go" />
                  </NavLink>
                </li>
              ))}
              <li>
                <NavLink to="/about">
                  <span><b>About the estimates</b><span className="soft">Where the numbers come from</span></span>
                  <NavIcon name="back" size={20} className="go" />
                </NavLink>
              </li>
              <li>
                <NavLink to="/terms">
                  <span><b>Terms and privacy</b><span className="soft">What you agreed to and what we store</span></span>
                  <NavIcon name="back" size={20} className="go" />
                </NavLink>
              </li>
            </ul>
            <p className="soft settings-version">Evexia version {__APP_VERSION__}</p>
          </nav>
        )}
        {open && (
          <section key={open.path} className="settings-page" aria-label={open.name}>
            {both && <h2>{open.name}</h2>}
            {open.page}
          </section>
        )}
      </div>
    </div>
  )
}

function NotForYou({ message }: { message: string | null }) {
  return (
    <div className="page">
      <Title back="/settings">Settings</Title>
      <PaintPanel className="note inset"><p>{message ?? 'This part is not available with your health answers.'}</p></PaintPanel>
    </div>
  )
}
