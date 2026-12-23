import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useDays, useMe, useMeals, useProfile } from '../api/queries'
import type { Access, Nutrition, Profile, Target } from '../api/types'
import { CameraDrawing, Frieze, LeafMeter, PaintButton, PaintPanel, Sea, WaveMeter, Wordmark } from '../art'
import { ChecksToday } from '../components/ChecksToday'
import { MealsToday } from '../components/MealsToday'
import { PointsToday } from '../components/PointsToday'
import { ErrorNote, NotReady } from '../components/Problem'
import { SettingsLink } from '../components/Shell'
import { StepsToday } from '../components/StepsToday'
import { Title } from '../components/Title'
import { Workout } from '../components/Workout'
import { addDays, longDate, today, weekOf } from '../lib/dates'
import { friezeDay } from '../lib/days'
import { useDrafts } from '../lib/draft'
import { count, gramsText, kg, tens } from '../lib/numbers'

const MODE = { gain: 'Gaining', lose: 'Losing', maintain: 'Keeping steady' }

function goalLine(p: Profile, mode: Profile['goal']) {
  const now = `${MODE[mode]}: ${kg(p.current_kg)} kg now`
  return p.goal === 'maintain' ? now : `${now}, ${gramsText(p.goal_kg)} kg goal`
}

export function Today() {
  const date = today()
  const navigate = useNavigate()
  const { state } = useLocation()
  const [saved] = useState<string | undefined>(state?.saved)
  const { meal: draft } = useDrafts()
  const me = useMe()
  const profile = useProfile()
  const access = profile.data?.access
  const near = [addDays(date, -1), date, addDays(date, 1)]
  const plan = useDays(near, access?.plan ?? false)
  const week = useDays(weekOf(date), access?.plan ?? false)
  const meals = useMeals(date, access?.food_log ?? false)

  useEffect(() => {
    // Shown once: a reload should not say "saved" again.
    if (state?.saved) navigate('.', { replace: true, state: null })
  }, [state, navigate])

  if (!profile.data || !access) return <NotReady of={[profile]} />
  if (access.plan && plan.days.length < 3) return <NotReady of={[plan]} />
  const { target, message } = profile.data
  const mine = profile.data.profile
  const day = plan.days[1]

  return (
    <div className="page">
      <Title tools={<><Wordmark className="phone-name" /><SettingsLink /></>} note={access.weight && mine ? goalLine(mine, mine.goal) : undefined}>{longDate(date)}</Title>
      {saved && <PaintPanel role="status" className="note inset"><p>{saved}</p></PaintPanel>}
      {me.data?.is_demo && (
        <PaintPanel className="note inset"><p>This is a sample account. Look around as you like. Changes are not saved.</p></PaintPanel>
      )}
      {access.food_log && Boolean(draft?.items.length) && (
        <PaintPanel className="note inset"><p>One meal is not saved yet.</p><p><Link to="/check" className="note-link">Continue checking your meal</Link></p></PaintPanel>
      )}
      {access.plan && <Frieze variant="today" days={plan.days.map((d) => friezeDay(d, date, 'no plan'))} className="today-frieze" />}
      <div className="columns">
        <div className="moving">
          {access.plan && day && <Workout day={day} week={week.days} />}
          {me.data && <ChecksToday user={me.data} access={access} />}
          {me.data && <StepsToday user={me.data} access={access} />}
          <PointsToday access={access} />
        </div>
        {message && (
          <PaintPanel className="note"><p>{message}</p>{!access.weight && <p><Link to="/settings/health" className="note-link">See my health answers</Link></p>}</PaintPanel>
        )}
        {access.food_log && (
          <section className="eaten" aria-label="Food today">
            {meals.data ? (
              <>
                <Eaten total={meals.data.total} target={target} access={access} />
                <MealsToday meals={meals.data.meals} access={access} />
              </>
            ) : meals.error ? (
              <>
                <ErrorNote error={meals.error} />
                <PaintButton variant="quiet" onClick={() => meals.refetch()}>Try again</PaintButton>
              </>
            ) : (
              <p role="status" className="soft">Loading your food</p>
            )}
          </section>
        )}
      </div>
      {access.food_log && (
        <Sea cloth="linen" className="page-sea camera-sea">
          <div className="add-food">
            <PaintButton size="big" full drawing={<CameraDrawing />} onClick={() => navigate('/photo')}>Take a food photo</PaintButton>
            <Link to="/type" className="sea-link">Type it instead</Link>
          </div>
        </Sea>
      )}
    </div>
  )
}

const middle = ([low, high]: [number, number], step: number) => Math.round((low + high) / 2 / step) * step

function Eaten({ total, target, access }: { total: Nutrition; target: Target | null; access: Access }) {
  const kcal = middle(total.kcal, 10)
  return (
    <>
      {access.calories && target?.mode === 'gain' && <WaveMeter label="Eaten, about" value={kcal} target={tens(target.kcal)} />}
      {access.calories && target && target.mode !== 'gain' && (
        <WaveMeter mode="around" label="Eaten, about" value={kcal} target={tens(target.kcal)} low={tens(target.kcal_low)} high={tens(target.kcal_high)} />
      )}
      {access.calories && !target && <p>Eaten, about <b>{count(kcal)} kcal</b></p>}
      {access.protein && target?.protein_g && <LeafMeter label="Protein, about" value={middle(total.protein, 1)} target={target.protein_g} />}
    </>
  )
}
