import { Link } from 'react-router'
import { useMe, useProfile } from '../api/queries'
import type { Access } from '../api/types'
import { Figure, FoodDrawing, Wall } from '../art'
import { NotReady } from '../components/Problem'
import { Outside, Shell } from '../components/Shell'
import { Title } from '../components/Title'
import { WARNING } from '../lib/health'
import { EXERCISE_SAFETY } from '../lib/terms'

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
          <p><Link to="/terms" className="sea-link" style={{ paddingInline: 0 }}>Terms and privacy</Link></p>
        </section>
        {show.food_log && <section>
          <h2>Food</h2>
          <div className="about-foods" aria-hidden="true">{(['rice', 'meat', 'egg', 'soup'] as const).map((k) => <FoodDrawing key={k} kind={k} size={56} />)}</div>
          <p>Google's Gemini names the foods and guesses the grams. It never gives the calories. Those come from our own food table, so please check the food and the amount each time.</p>
          <p>Foods marked "USDA" use numbers from {out('https://fdc.nal.usda.gov/', 'USDA FoodData Central')}. Foods marked "Our recipe, estimated" are Filipino dishes we worked out from a written recipe. Your own cooking can differ, so their range is wider.</p>
          <p>We have not measured how accurate the calories are for Filipino meals. Many of our own dishes have more calories than published values we found, so they may be too high.</p>
        </section>}
        {show.calories && <section>
          <h2>Your daily target</h2>
          <p>We estimate what your body uses with the {out('https://pubmed.ncbi.nlm.nih.gov/2305711/', 'Mifflin formula')}, then multiply it for how active your day is. It uses your weight, height, age and sex. We do not know how accurate it is for Filipinos.</p>
          <p>To gain, we add about 300 kcal a day, the low end of what {out('https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/healthy-ways-to-gain-weight/', 'the NHS suggests')}. To lose, we take away up to 500 kcal, never more than 20% of your daily need, and never go below 1,200 kcal for women or 1,500 kcal for men.</p>
          <p>Just after midnight on Monday we look at your average weight for the full week before. After two weeks with 4 or more weigh-ins in each, the target can change, usually by 100 kcal at most. It can change more to stay inside a safety limit, when you reach your goal, or when you save new answers.</p>
        </section>}
        {show.plan && <section>
          <h2>Exercise</h2>
          <div aria-hidden="true"><Figure pose="lunge" size={110} /></div>
          <p>The plan follows fixed rules for your place, days and level, with at least one rest day. The {out('https://pmc.ncbi.nlm.nih.gov/articles/PMC7719906', 'World Health Organization')} suggests 150 to 300 minutes of moderate movement a week and strength on 2 or more days.</p>
          {EXERCISE_SAFETY.map((text) => <p key={text}>{text}</p>)}
        </section>}
        {/* The same rule as the server's: no steps or camera check after an eating disorder answer, which also hides the food log. */}
        {show.plan && show.food_log && <section>
          <h2>Steps and the camera check</h2>
          <p>Steps come from the step sensor in your phone, only in the Android app. The camera check counts squats and push-ups, and times planks, from the live picture. The picture is not saved or sent.</p>
          <p>Both can miss some or count too many. We have not measured how accurate they are. The camera does not check if you move safely, so do not go lower than feels right.</p>
          <p>Evexia sets no step goal. Any movement is better than none, so start small and add more slowly. Steps and reps never change your daily target or add food calories.</p>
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

