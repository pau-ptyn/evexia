import type { Profile } from '../api/types'
import { answerHealth, answerSex, asksDoctor, asksPregnancy, healthAnswers, type HealthDraft } from '../lib/answers'
import type { Errors } from '../lib/formErrors'
import { needsDoctor } from '../lib/health'
import { Choice, Question } from './Form'

const QUESTIONS: { name: keyof HealthDraft; legend: string; help?: string }[] = [
  { name: 'pregnant_or_breastfeeding', legend: 'Are you pregnant or breastfeeding?' },
  { name: 'eating_disorder', legend: 'Do you have an eating disorder, or did you have one before?' },
  { name: 'kidney_disease', legend: 'Do you have kidney disease?' },
  {
    name: 'other_condition',
    legend: 'Does any of this fit you?',
    help: 'Diabetes or another health condition, regular medicine, a diet from a doctor, or losing weight without trying.',
  },
]

interface HealthFieldsProps {
  sex: Profile['sex'] | ''
  value: HealthDraft
  onChange: (next: HealthDraft, sex: Profile['sex'] | '') => void
  errors: Errors
}

/** Sex comes first, because it decides if the pregnancy question is asked. */
export function HealthFields({ sex, value, onChange, errors }: HealthFieldsProps) {
  const ask = (name: keyof HealthDraft, legend: string, help?: string) => (
    <Question key={name} legend={legend} help={help} error={errors[name]} row>
      {[true, false].map((answer) => (
        <Choice key={String(answer)} name={name} label={answer ? 'Yes' : 'No'} checked={value[name] === answer} onChange={() => onChange(answerHealth(value, name, answer), sex)} />
      ))}
    </Question>
  )
  return (
    <>
      <Question legend="Sex" help="This decides which questions and numbers fit you." error={errors.sex} row>
        {(['female', 'male'] as const).map((s) => (
          <Choice key={s} name="sex" label={s === 'female' ? 'Female' : 'Male'} checked={sex === s} onChange={() => onChange(answerSex(value, sex, s), s)} />
        ))}
      </Question>
      {QUESTIONS.filter((q) => q.name !== 'pregnant_or_breastfeeding' || asksPregnancy(value, sex)).map((q) => ask(q.name, q.legend, q.help))}
      {asksDoctor(value) &&
        ask('doctor_ok', 'Did a doctor say it is safe for you to change your weight and to exercise?', needsDoctor(healthAnswers(value)) ? 'Until then, we do not set a target or an exercise plan.' : undefined)}
    </>
  )
}
