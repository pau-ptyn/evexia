import type { ReactNode } from 'react'
import type { Profile } from '../api/types'
import { FoodDrawing, PaintField } from '../art'
import { birthInWords, today } from '../lib/dates'
import type { BodyDraft } from '../lib/answers'
import type { Errors } from '../lib/formErrors'
import { Choice, Question } from './Form'

interface FieldsProps {
  value: BodyDraft
  onChange: (next: BodyDraft) => void
  errors: Errors
}

/** `why` explains the sex question. People who see no calories must not read about them here. */
export function PersonFields({ value, onChange, errors, why = 'We use this only if your health answers change later.' }: FieldsProps & { why?: string }) {
  return (
    <>
      <PaintField label="Date of birth" type="date" min="1900-01-01" max={today()} autoComplete="bday" help={birthInWords(value.birth_date)} value={value.birth_date} error={errors.birth_date} onChange={(e) => onChange({ ...value, birth_date: e.target.value })} />
      <Question legend="Sex" help={why} error={errors.sex} row>
        {(['female', 'male'] as const).map((sex) => (
          <Choice key={sex} name="sex" label={sex === 'female' ? 'Female' : 'Male'} checked={value.sex === sex} onChange={() => onChange({ ...value, sex })} />
        ))}
      </Question>
    </>
  )
}

const ACTIVITIES: { value: Profile['activity']; label: string; help: string }[] = [
  { value: 'sitting', label: 'Mostly sitting', help: 'Desk work or studying' },
  { value: 'light', label: 'Light', help: 'Some standing and walking' },
  { value: 'moderate', label: 'Moderate', help: 'On your feet most of the day' },
  { value: 'very_active', label: 'Very active', help: 'Heavy physical work' },
]

/** `goalLine` replaces the goal question where it was asked before. `keepsSteady` is true after the goal was reached. Then "keep my weight" is a choice too. */
export function BodyFields({ value, onChange, errors, keepsSteady, goalLine }: FieldsProps & { keepsSteady?: boolean; goalLine?: ReactNode }) {
  const type = (name: 'current_kg' | 'goal_kg' | 'height_cm') => ({
    value: value[name],
    error: errors[name],
    inputMode: 'decimal' as const,
    autoComplete: 'off',
    onChange: (e: { target: { value: string } }) => onChange({ ...value, [name]: e.target.value }),
  })
  const goal = (g: Profile['goal']) => ({ name: 'goal', checked: value.goal === g, onChange: () => onChange({ ...value, goal: g }) })
  return (
    <>
      {goalLine ?? <Question legend="What is your goal?" error={errors.goal} row>
        <Choice {...goal('gain')} label="Gain weight" drawing={<FoodDrawing kind="rice" size={36} />} />
        <Choice {...goal('lose')} label="Lose weight" drawing={<FoodDrawing kind="vegetables" size={36} />} />
        {keepsSteady && <Choice {...goal('maintain')} label="Keep my weight" drawing={<FoodDrawing kind="egg" size={36} />} />}
      </Question>}
      <div className="pair">
        <PaintField label="Weight now" unit="kg" {...type('current_kg')} />
        {value.goal !== 'maintain' && <PaintField label="Goal weight" unit="kg" {...type('goal_kg')} />}
        <PaintField label="Height" unit="cm" {...type('height_cm')} />
      </div>
      <PersonFields value={value} onChange={onChange} errors={errors} why="The calorie formula needs this." />
      <Question legend="How active is a normal day?" help="Not counting exercise." error={errors.activity}>
        {ACTIVITIES.map((a) => (
          <Choice key={a.value} name="activity" label={a.label} help={a.help} checked={value.activity === a.value} onChange={() => onChange({ ...value, activity: a.value })} />
        ))}
      </Question>
    </>
  )
}
