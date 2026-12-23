import { useState } from 'react'
import { useSaveProfile } from '../../api/queries'
import type { Access, Profile, ProfilePage } from '../../api/types'
import { PaintPanel } from '../../art'
import { BodyFields } from '../../components/BodyFields'
import { ExerciseFields } from '../../components/ExerciseFields'
import { Form } from '../../components/Form'
import { HealthFields } from '../../components/HealthFields'
import { BODY_FIELDS, bodyAnswers, bodyErrors, bodyFrom, EXERCISE_FIELDS, exerciseErrors, HEALTH_FIELDS, healthAnswers, healthErrors, healthFrom, NO_BODY, type BodyDraft, type ExerciseAnswers, type ExerciseDraft } from '../../lib/answers'
import { asksForWeight } from '../../lib/health'
import { targetText } from '../../lib/numbers'

function Saved({ page }: { page: ProfilePage | undefined }) {
  if (!page) return null
  const { target, access, message } = page
  return (
    <PaintPanel role="status" className="note">
      <p><b>Saved</b></p>
      {access.calories && target && <p>Your target: {targetText(target).toLowerCase()} a day. {target.reason}</p>}
      {message && <p>{message}</p>}
    </PaintPanel>
  )
}

export function GoalSettings({ profile }: { profile: Profile }) {
  const [draft, setDraft] = useState(() => bodyFrom(profile))
  const save = useSaveProfile()
  return (
    <>
      <Form fields={BODY_FIELDS} check={() => bodyErrors(draft)} onSend={() => save.mutate({ ...profile, ...bodyAnswers(draft) })} error={save.error} busy={save.isPending} button="Save changes">
        {(errors) => <BodyFields value={draft} errors={errors} keepsSteady={profile.goal === 'maintain'} onChange={(next) => { save.reset(); setDraft(next) }} />}
      </Form>
      <Saved page={save.data} />
    </>
  )
}

export function ExerciseSettings({ profile }: { profile: Profile }) {
  const [draft, setDraft] = useState<ExerciseDraft>({ place: profile.place, days_per_week: profile.days_per_week, level: profile.level })
  const save = useSaveProfile()
  return (
    <>
      <p>A change starts today. Workouts you already did stay as they are.</p>
      <Form fields={EXERCISE_FIELDS} check={() => exerciseErrors(draft)} onSend={() => save.mutate({ ...profile, ...(draft as ExerciseAnswers) })} error={save.error} busy={save.isPending} button="Save changes">
        {(errors) => <ExerciseFields value={draft} errors={errors} onChange={(next) => { save.reset(); setDraft(next) }} />}
      </Form>
      {save.data && <PaintPanel role="status" className="note"><p><b>Saved</b></p><p>Your plan is updated from today.</p></PaintPanel>}
    </>
  )
}

export function HealthSettings({ profile, access }: { profile: Profile; access: Access }) {
  const [health, setHealth] = useState(() => healthFrom(profile))
  const [body, setBody] = useState<BodyDraft>({ ...NO_BODY, birth_date: profile.birth_date, sex: profile.sex })
  const save = useSaveProfile()
  // Until now weight was hidden, so what is stored may be missing or old. Ask before it is used for a target.
  const needsBody = !access.weight && asksForWeight(healthAnswers(health))
  const check = () => ({ ...healthErrors(health), ...(needsBody ? bodyErrors(body) : {}) })
  return (
    <>
      <p>These answers decide what Evexia may show you. A change works at once. They are never sent to Google.</p>
      <Form
        fields={[...HEALTH_FIELDS, ...(needsBody ? BODY_FIELDS : [])]} check={check} error={save.error} busy={save.isPending} button="Save changes"
        onSend={() => save.mutate({ ...profile, ...healthAnswers(health), ...(needsBody ? bodyAnswers(body) : {}) })}
      >
        {(errors) => (
          <>
            <HealthFields value={health} errors={errors} onChange={(next) => { save.reset(); setHealth(next) }} />
            {needsBody && (
              <>
                <h3>Your body and goal</h3>
                <p>With these answers we can set a target, so please fill these in again.</p>
                <BodyFields value={body} onChange={setBody} errors={errors} />
              </>
            )}
          </>
        )}
      </Form>
      <Saved page={save.data} />
    </>
  )
}
