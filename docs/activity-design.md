# Real steps and exercise check

The owner asked for this on 2026-12-23: the real camera, real steps while the phone is used, and exercise checked by video. **No fake or sample numbers anywhere.** When something cannot be measured, the screen says so. Rewards and money are not part of this.

## Rules

- Steps come only from the phone's own step sensor. No sensor: say "This phone has no step sensor". The website cannot count steps and says it needs the Android app.
- Counting goes on while other apps are open or the screen is off. Android needs a notification for that, and the person turns it on and off.
- The exercise check uses the live camera. Pictures and video are never saved or sent. Only the exercise, reps and seconds are saved. Planks have no reps: a timer runs only while the body is in the position (`src/pose/hold.ts`).
- Exercises that can be checked now: squats, push-ups, planks and side planks.
- Steps and reps never change the calorie target, and never add food calories.
- A check does not mark the workout as done. The person still does that.
- `access.activity` = `access.plan` and no eating disorder answer. Without it, both features are hidden and the API answers 403 `not_available`.
- No streaks, no guilt, no "burn it off" text, no goal of 10,000 steps.
- The sample account is read-only.
- Days use the same time zone as `backend/app/clock.py`.

## API, under `/api/activity`

| Call | Body | Answer |
|---|---|---|
| `GET /week/{monday}` | | `{"days": [{"date", "steps": int or null, "checks": [Check]}]}`, always 7 days |
| `PUT /steps` | `{"days": [{"date", "steps"}], "deleted_at": time or null}`, 1 to 8 days, 0 to 100000 steps. `deleted_at`: see "Deleted steps" | `{"days": [{"date", "steps"}]}`, the saved days. Keeps the higher number for a day. Days in the future or older than 7 days are skipped. 409 `steps_deleted` when `deleted_at` is not the account's time |
| `POST /checks` | `{"client_id": uuid, "exercise": "squat", "push_up", "plank" or "side_plank", "reps": 1 to 500, or null for planks, "seconds": 1 to 3600}` | 201 `Check`, saved for today. The same `client_id` again gives the same row |
| `DELETE /checks/{id}` | | 204, also when `access.activity` is false |
| `DELETE /steps` | | 204, deletes all saved steps and sets `steps_deleted_at`, also when `access.activity` is false |

New steps and checks answer 403 `terms_needed` until the person agrees to the terms we have now, with `POST /api/auth/terms {"terms": TERMS}`. `/api/auth/me` has `terms_ok` and `steps_deleted_at` (time or null).

`Check` = `{"id", "exercise", "reps", "seconds", "at"}`. Both tables are in the data export and go away with the account.

### Deleted steps

A phone that was not there when the steps were deleted still has them, and must not bring them back.

- The server keeps the time of the last deletion in `users.steps_deleted_at`. The phone keeps the time it knew when its numbers began, and sends it with them as `deleted_at`.
- The server saves only when both are **the same**. It compares no clocks: the time is only a name for "after this deletion". A save and a deletion at the same moment wait for each other.
- When the account has another time than the phone, the app first deletes the phone's numbers with `clear({goOn: true})`, then stores the new time, then may save again. After a 409 it asks `/api/auth/me` again and does the same.
- So on the day of the deletion, counting begins at zero. The phone cannot know which steps came after the deletion, so steps between the deletion and the next time the app is open and online are lost. We never guess them.

## Android plugin `Steps`

| Method | Answer |
|---|---|
| `status()` | `{supported, allowed, on}` |
| `start({date, steps})` | asks for permission if needed, starts counting, answers like `status()`. `steps` is what the account has for `date`, today. The day goes on from the higher number, the phone's or this one; they are never added. So nothing is lost after log out and log in on one day |
| `stop()` | stops counting and removes the notification, keeps the numbers |
| `days()` | `{days: [{date, steps}]}`, the last 8 days that have a number |
| `clear()` | stops and deletes every number on the phone, used at log out and account deletion |
| `clear({goOn: true})` | deletes every number, and goes on from zero if counting is on |
| event `steps` | `{date, steps}`, today's total |
| event `status` | like `status()`, when the Stop button of the notification was pressed |

- The phone keeps the 8 days that changed last, not the 8 newest dates. A clock that was far ahead then takes one place for a while and does not delete the good days.
- To turn on, the app needs the internet: it reads `/api/auth/me` first and then today's number. In the other order, a deletion between the two would let the old number through.
- When `/api/auth/me` says `not_signed_in` (login ended, account deleted on the website), the app stops counting. The numbers stay on the phone for their owner, and are deleted when another person logs in. The sample account deletes nothing. This happens when the app is opened: until then the phone counts on.

## Web modules

```ts
// src/lib/steps.ts
type StepStatus = { supported: boolean; allowed: boolean; on: boolean }
// src/pose/types.ts
type Exercise = 'squat' | 'push_up' | 'plank' | 'side_plank'
type Point = { x: number; y: number; z: number; visibility: number } // 33 MediaPipe points, x and y from 0 to 1
type Hint = 'whole_body' | 'step_back' | 'turn_side' | 'go_lower' | null
type RepState = { reps: number; phase: 'unknown' | 'up' | 'down'; depth: number; hint: Hint } // depth 0 to 1
// src/pose/reps.ts
createCounter(exercise: Exercise): { push(points: Point[] | null, timeMs: number, aspect: number): RepState }
// src/pose/camera.ts
type PoseErrorCode = 'denied' | 'no_camera' | 'busy' | 'unsupported' | 'load'
class PoseError extends Error { code: PoseErrorCode }
startPose(video: HTMLVideoElement, onFrame: (points: Point[] | null, timeMs: number, aspect: number) => void,
  facing?: 'user' | 'environment'): Promise<{ stop(): void }>
```

The lead owns `App.tsx`, `queries.ts`, `types.ts`, `Today.tsx`, the settings list and all wiring.
