import { Figure, PaintField } from '../art'
import type { ExerciseDraft } from '../lib/answers'
import type { Errors } from '../lib/formErrors'
import { Choice, Question } from './Form'

const PLACES = [
  { value: 'home', label: 'At home, no equipment', pose: 'squat', exercise: 'half-squat' },
  { value: 'home_equipment', label: 'At home, with dumbbells or bands', pose: 'hinge', exercise: undefined },
  { value: 'gym', label: 'At a gym', pose: 'press', exercise: 'machine-chest-press' },
] as const

export function ExerciseFields({ value, onChange, errors }: { value: ExerciseDraft; onChange: (next: ExerciseDraft) => void; errors: Errors }) {
  return (
    <>
      <Question legend="Where do you exercise?" error={errors.place}>
        {PLACES.map((p) => (
          <Choice key={p.value} name="place" label={p.label} drawing={<span className="choice-figure"><Figure pose={p.pose} exercise={p.exercise} narrow size={54} /></span>} checked={value.place === p.value} onChange={() => onChange({ ...value, place: p.value })} />
        ))}
      </Question>
      <PaintField as="select" label="Days a week" help="At least one day is always for rest." value={value.days_per_week} error={errors.days_per_week} onChange={(e) => onChange({ ...value, days_per_week: Number(e.target.value) })}>
        {!value.days_per_week && <option value={0} disabled>Choose</option>}
        {[2, 3, 4, 5, 6].map((n) => (
          <option key={n} value={n}>{n} days</option>
        ))}
      </PaintField>
      <Question legend="How used to exercise are you?" error={errors.level}>
        <Choice name="level" label="Beginner" help="New to it, or starting again" checked={value.level === 'beginner'} onChange={() => onChange({ ...value, level: 'beginner' })} />
        <Choice name="level" label="Intermediate" help="Regular exercise for a few months or more" checked={value.level === 'intermediate'} onChange={() => onChange({ ...value, level: 'intermediate' })} />
      </Question>
    </>
  )
}
