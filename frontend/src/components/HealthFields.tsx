import { PaintChoice } from '../art'
import { answerHealth, asksDoctor, healthAnswers, type HealthDraft } from '../lib/answers'
import type { Errors } from '../lib/formErrors'
import { needsDoctor } from '../lib/health'
import { Question } from './Form'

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

export function HealthFields({ value, onChange, errors }: { value: HealthDraft; onChange: (next: HealthDraft) => void; errors: Errors }) {
  const ask = (name: keyof HealthDraft, legend: string, help?: string) => (
    <Question key={name} legend={legend} help={help} error={errors[name]} row>
      {[true, false].map((answer) => (
        <PaintChoice key={String(answer)} name={name} label={answer ? 'Yes' : 'No'} checked={value[name] === answer} onChange={() => onChange(answerHealth(value, name, answer))} />
      ))}
    </Question>
  )
  return (
    <>
      {QUESTIONS.map((q) => ask(q.name, q.legend, q.help))}
      {asksDoctor(value) &&
        ask('doctor_ok', 'Did a doctor say it is safe for you to change your weight and to exercise?', needsDoctor(healthAnswers(value)) ? 'Until then, we do not set a target or an exercise plan.' : undefined)}
    </>
  )
}
