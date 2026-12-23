import { EXERCISES } from './bodies'
import { useState, type ReactNode } from 'react'
import {
  BadgeDrawing, CameraDrawing, DayMark, Figure, FOOD_KINDS, FoodDrawing, Frieze, LeafMeter, LoadingScreen, Logo, NavIcon, NavTile, PaintButton, PaintChoice,
  PaintField, PaintPanel, PaintPatch, PlateDrawing, POSES, RewardCloth, Sea, STATE_WORDS, Wall, WaveMeter, Wordmark,
  type BadgeId, type DayState, type FigureMode, type FriezeDay, type NavIconName,
} from './index'

const MODES: FigureMode[] = ['painted', 'half', 'faded', 'outline']
const STATES: DayState[] = ['done', 'missed', 'today', 'rest', 'upcoming', 'expected']
const ICONS: NavIconName[] = ['today', 'calendar', 'progress', 'settings', 'back', 'close', 'add', 'search']
const BADGES: BadgeId[] = ['first_check', 'squats_100', 'push_ups_100', 'plank_60', 'steps_5000', 'steps_100000', 'active_10', 'points_500']
const row = { display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'end' } as const

const APPROVED: FriezeDay[] = [
  { label: 'Mon', pose: 'squat', state: 'done' },
  { label: 'Tue', pose: 'pull', state: 'missed' },
  { label: 'Wed', pose: 'push', state: 'today' },
  { label: 'Thu', pose: 'rest', state: 'rest' },
  { label: 'Fri', pose: 'lunge', state: 'upcoming', note: 'Legs' },
  { label: 'Sat', pose: 'walk', state: 'upcoming', note: 'Walk' },
  { label: 'Sun', pose: 'rest', state: 'rest' },
]
const OTHER: FriezeDay[] = [
  { label: 'Mon', pose: 'push', state: 'done', note: 'Push' },
  { label: 'Tue', pose: 'rest', state: 'rest' },
  { label: 'Wed', pose: 'hinge', state: 'done' },
  { label: 'Thu', pose: 'core', state: 'missed' },
  { label: 'Fri', pose: 'press', state: 'today' },
  { label: 'Sat', pose: 'stretch', state: 'upcoming' },
  { label: 'Sun', pose: 'rest', state: 'rest' },
]
const NEXT: FriezeDay[] = (['push', 'core', 'pull', 'press', 'squat', 'hinge', 'rest'] as const).map((pose, i) => ({
  label: APPROVED[i].label,
  pose,
  state: pose === 'rest' ? 'rest' : 'expected',
}))

function Part({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  return (
    <section style={{ padding: wide ? '20px 0' : 20 }}>
      <h2 style={{ fontSize: 19, marginBottom: 12, paddingInline: wide ? 20 : 0 }}>{title}</h2>
      {children}
    </section>
  )
}

export default function Gallery() {
  const [done, setDone] = useState(false)
  const [day, setDay] = useState(2)
  const finish = (days: FriezeDay[]) => (done ? days.map((d): FriezeDay => (d.state === 'today' ? { ...d, state: 'done', isToday: true } : d)) : days)
  return (
    <Wall>
      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '18px 20px 20px' }}>
        <h1 style={{ fontSize: 23 }}>Drawing gallery</h1>
        <Wordmark />
      </div>

      <Frieze days={finish(APPROVED.slice(1, 4))} variant="today" />
      <div style={{ padding: 20 }}>
        <PaintButton variant="outline" onClick={() => setDone(!done)}>{done ? 'Mark as not done' : 'Mark as done'}</PaintButton>
      </div>
      <Part title="Week" wide><Frieze days={finish(APPROVED)} variant="week" onSelectDay={setDay} selected={day} /></Part>
      <Part title="Another week" wide><Frieze days={finish(OTHER)} variant="week" label="Another week" /></Part>
      <Part title="Next week" wide><Frieze days={NEXT} variant="week" label="Next week" /></Part>
      <Part title="Past week" wide>
        <Frieze days={OTHER.map((d) => (d.state === 'rest' ? d : { ...d, state: 'done' }))} variant="week" label="Past week" />
      </Part>

      <Part title="Logo">
        <div style={row}>
          <Logo size={200} />
          <Logo size={64} />
          <Logo size={24} withName />
          <Logo size={64} icon="square" />
          <Logo size={64} icon="round" />
        </div>
      </Part>

      <Part title="Figures">
        {POSES.map((pose) => (
          <div key={pose} style={{ ...row, marginBottom: 14 }}>
            <span style={{ width: 60 }}>{pose}</span>
            {MODES.map((mode) => <Figure key={mode} pose={pose} mode={mode} size={96} />)}
            <Figure pose={pose} hair="short" size={96} />
            <Figure pose={pose} hair="bun" size={96} narrow />
          </div>
        ))}
      </Part>

      <Part title="Exercises" wide>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18 }}>
          {Object.keys(EXERCISES).map((id) => (
            <figure key={id} data-exercise={id} style={{ width: 300, margin: 0, padding: 8 }}>
              <Figure pose="rest" exercise={id} size={210} />
              <div style={{ display: 'flex', alignItems: 'end', gap: 16 }}><Figure pose="rest" exercise={id} size={72} /><Figure pose="rest" exercise={id} size={72} mode="outline" /></div>
              <figcaption>{id}</figcaption>
            </figure>
          ))}
        </div>
      </Part>

      <Part title="Meters">
        <div style={{ display: 'grid', gap: 18 }}>
          <WaveMeter label="Eaten, about" value={1240} target={2550} />
          <LeafMeter label="Protein, about" value={52} target={95} />
          <WaveMeter label="Eaten, above the target" value={2900} target={2550} />
          <WaveMeter label="Eaten, nothing yet" value={0} target={2550} />
          <WaveMeter mode="around" label="Eaten, about" value={[1100, 1380]} target={1800} />
          <WaveMeter mode="around" label="Eaten, in the zone" value={1810} target={1800} />
          <WaveMeter mode="around" label="Eaten, above the zone" value={2250} target={1800} />
        </div>
      </Part>

      <Part title="Day marks">
        <div style={row}>
          {STATES.map((state, i) => (
            <div key={state}><DayMark state={state} seed={i + 4} label={null} />{STATE_WORDS[state]}</div>
          ))}
          <div><DayMark state="rest" future label={null} />Rest to come</div>
          <div style={{ position: 'relative', isolation: 'isolate', width: 52, height: 46 }}>
            <PaintPatch tone="day" />
            <div style={{ position: 'relative', padding: '5px 11px', textAlign: 'center', fontWeight: 800, lineHeight: '20px' }}>23<DayMark state="today" /></div>
          </div>
        </div>
      </Part>

      <Part title="Badges">
        <div id="badges" style={{ display: 'grid', gap: 16 }}>
          {[72, 120].flatMap((size) => [true, false].map((earned) => (
            <div key={`${size}${earned}`} style={row}>{[...BADGES, 'not_known'].map((id) => <BadgeDrawing key={id} id={id} earned={earned} size={size} />)}</div>
          )))}
          <div style={row}>{[72, 120].flatMap((size) => [50, 100, 200].map((pesos) => <RewardCloth key={`${size}${pesos}`} pesos={pesos} size={size} />))}</div>
        </div>
      </Part>

      <Part title="Plate" wide>
        <PlateDrawing />
        <PlateDrawing foods={['fish', 'vegetables']} />
        <PlateDrawing foods={[]} label="Drawing of an empty plate" />
      </Part>
      <Part title="Foods">
        <div style={row}>
          {FOOD_KINDS.map((kind) => (
            <div key={kind} style={{ textAlign: 'center', fontSize: 14 }}><FoodDrawing kind={kind} size={72} />{kind}</div>
          ))}
          {FOOD_KINDS.map((kind) => <FoodDrawing key={kind} kind={kind} />)}
        </div>
      </Part>

      <Part title="Fields and choices">
        <div style={{ display: 'grid', gap: 16, maxWidth: 420 }}>
          <PaintField label="Weight now" unit="kg" help="Without shoes" inputMode="decimal" defaultValue="58.0" />
          <PaintField label="Goal weight" unit="kg" error="Enter a number above 58" defaultValue="50" />
          <PaintField as="select" label="Activity"><option>Sitting most of the day</option><option>Light</option></PaintField>
          <PaintField as="textarea" label="What did you eat?" placeholder="2 cups rice and adobo" />
          <PaintChoice name="goal" label="Gain weight" help="A little more food each day" drawing={<FoodDrawing kind="rice" size={40} />} defaultChecked />
          <PaintChoice name="goal" label="Lose weight" />
          <PaintChoice type="checkbox" label="I am 18 or older" defaultChecked />
        </div>
      </Part>
      <Part title="Panels and buttons on linen">
        <div style={{ display: 'grid', gap: 14 }}>
          <PaintPanel tone="check"><b>Chicken adobo</b><p>Not sure, please check</p></PaintPanel>
          <PaintPanel>You are offline. Your meals will load when you are back.</PaintPanel>
          <div style={row}>
            <PaintButton>Save meal</PaintButton>
            <PaintButton variant="outline">Add a food</PaintButton>
            <PaintButton variant="quiet">Type it instead</PaintButton>
            <PaintButton disabled>Save meal</PaintButton>
            <PaintButton busy busyLabel="Saving">Save meal</PaintButton>
          </div>
        </div>
      </Part>

      <Sea>
        <div style={{ display: 'grid', gap: 20 }}>
          <h2 style={{ fontSize: 19 }}>On the navy cloth</h2>
          <PaintButton size="big" full drawing={<CameraDrawing />}>Take a food photo</PaintButton>
          <div style={row}>
            <PaintButton>Save meal</PaintButton>
            <PaintButton variant="outline">Add a food</PaintButton>
            <PaintButton variant="quiet">Type it instead</PaintButton>
            <PaintButton variant="outline" disabled>Add a food</PaintButton>
            <PaintButton busy>Save meal</PaintButton>
          </div>
          <PaintField label="Search food" help="English or Filipino" error="Type 2 letters or more" />
          <WaveMeter mode="around" label="Eaten, about" value={1650} target={1800} />
          <WaveMeter label="Eaten, about" value={1240} target={2550} />
          <div style={row}>{ICONS.map((name) => <NavIcon key={name} name={name} label={name} />)}</div>
          <Logo withName />
        </div>
      </Sea>
      <Sea cloth="linen">
        <PaintButton size="big" full drawing={<CameraDrawing />}>Take a food photo</PaintButton>
      </Sea>
      <Sea>
        <Logo size={52} />
        <nav aria-label="Example" style={{ display: 'flex', justifyContent: 'space-around' }}>
          <NavTile name="today" active>Today</NavTile>
          <NavTile name="calendar">Calendar</NavTile>
          <NavTile name="progress">Progress</NavTile>
        </nav>
      </Sea>
      <LoadingScreen slow />
    </Wall>
  )
}
