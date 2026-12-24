import { useState } from 'react'
import { joinDate, MONTHS, splitDate } from '../lib/dates'
import { FieldPart, Question } from './Form'

const digits = (text: string, most: number) => text.replace(/\D/g, '').slice(0, most)

/** Three small answers, because a calendar needs hundreds of taps to reach a birth year. The value stays empty until they make a real date. */
export function BirthDate({ value, error, onChange }: { value: string; error?: string; onChange: (date: string) => void }) {
  const [parts, setParts] = useState(() => splitDate(value))
  const change = (part: Partial<typeof parts>) => {
    const next = { ...parts, ...part }
    setParts(next)
    onChange(joinDate(next))
  }
  const full = parts.month && parts.day && parts.year.length === 4
  const wrong = full && !joinDate(parts) ? 'This day does not exist. Check the day, month and year.' : error
  return (
    <Question legend="Date of birth" error={wrong}>
      <div className="birth">
        <FieldPart as="select" label="Month" autoComplete="bday-month" value={parts.month} onChange={(e) => change({ month: e.target.value })}>
          <option value="" disabled>Choose</option>
          {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
        </FieldPart>
        <FieldPart label="Day" inputMode="numeric" autoComplete="bday-day" value={parts.day} onChange={(e) => change({ day: digits(e.target.value, 2) })} />
        <FieldPart label="Year" inputMode="numeric" autoComplete="bday-year" value={parts.year} onChange={(e) => change({ year: digits(e.target.value, 4) })} />
      </div>
    </Question>
  )
}
