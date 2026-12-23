import { Link } from 'react-router'
import { useMe, useProfile } from '../api/queries'
import type { Access } from '../api/types'
import { Figure, FoodDrawing, Wall } from '../art'
import { NotReady } from '../components/Problem'
import { Outside, Shell } from '../components/Shell'
import { Title } from '../components/Title'
import { WARNING } from '../lib/health'

const out = (href: string, text: string) => <a href={href} target="_blank" rel="noreferrer">{text}</a>

const EVERYTHING = { calories: true, food_log: true, plan: true }

/** People who should not see calories do not see them here either. */
function Estimates({ back, show }: { back: string; show: Pick<Access, 'calories' | 'food_log' | 'plan'> }) {
  return (
    <div className="page">
      <Title back={back}>About the estimates</Title>
      <div className="reading">
        <section>
          <h2>Not medical advice</h2>
          {WARNING.map((text) => <p key={text}>{text}</p>)}
          <p>No health professional has checked the rules in this app.</p>
          <p><Link to="/terms">Terms and privacy</Link></p>
        </section>
        {show.food_log && <section>
          <h2>Food</h2>
          <div className="about-foods" aria-hidden="true">{(['rice', 'meat', 'egg', 'soup'] as const).map((k) => <FoodDrawing key={k} kind={k} size={56} />)}</div>
          <p>Google's Gemini names the foods and guesses the grams. It never gives the calories. Those come from our own food table, so please check the food and the amount each time.</p>
          <p>Foods marked "USDA" use numbers from {out('https://fdc.nal.usda.gov/', 'USDA FoodData Central')}. Foods marked "Our recipe, estimated" are Filipino dishes we worked out from a written recipe. Your own cooking can differ, so their range is wider.</p>
          <p>We have not measured how accurate the calories are for Filipino meals.</p>
        </section>}
        {show.calories && <section>
          <h2>Daily target</h2>
          <p>We estimate what your body uses with the {out('https://pubmed.ncbi.nlm.nih.gov/2305711/', 'Mifflin formula')}, then multiply it for how active your day is. It uses your weight, height, age and sex. We do not know how accurate it is for Filipinos.</p>
          <p>To gain, we add about 300 kcal a day, the low end of what {out('https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/healthy-ways-to-gain-weight/', 'the NHS suggests')}. To lose, we take away up to 500 kcal, never more than 20% of your daily need, and never go below 1,200 kcal for women or 1,500 kcal for men.</p>
          <p>Just after midnight on Monday we look at your average weight for the full week before. After two weeks with 4 or more weigh-ins in each, the target can change, usually by 100 kcal at most. It can change more to stay inside a safety limit, when you reach your goal, or when you save new answers.</p>
        </section>}
        {show.plan && <section>
          <h2>Exercise</h2>
          <div aria-hidden="true"><Figure pose="lunge" size={110} /></div>
          <p>The plan follows fixed rules for your place, days and level, with at least one rest day. The {out('https://pmc.ncbi.nlm.nih.gov/articles/PMC7719906', 'World Health Organization')} suggests 150 to 300 minutes of moderate movement a week and strength on 2 or more days.</p>
          <p>Stop if something hurts.</p>
        </section>}
      </div>
    </div>
  )
}

function SignedIn() {
  const profile = useProfile()
  return <Shell flow>{profile.data ? <Estimates back="/settings" show={profile.data.profile ? profile.data.access : EVERYTHING} /> : <NotReady of={[profile]} />}</Shell>
}

/** Open to everyone, so it brings its own frame. */
export function About() {
  const me = useMe()
  // Wait first: calorie facts must not flash up for someone who should not see them.
  if (me.isPending) return <Wall><NotReady of={[me]} /></Wall>
  if (me.data) return <SignedIn />
  return (
    <Outside art={<Figure pose="walk" size={300} />}>
      <Estimates back="/welcome" show={EVERYTHING} />
      <p><Link to="/welcome">Go to the start page</Link></p>
    </Outside>
  )
}

