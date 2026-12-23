# Real steps and exercise check

The owner asked for this on 2026-12-23: the real camera, real steps while the phone is used, and exercise checked by video. **No fake or sample numbers anywhere.** When something cannot be measured, the screen says so. Rewards and money are not part of this.

## Rules

- Steps come only from the phone's own step sensor. No sensor: say "This phone has no step sensor". The website cannot count steps and says it needs the Android app.
- Counting goes on while other apps are open or the screen is off. Android needs a notification for that, and the person turns it on and off.
- The exercise check uses the live camera. Pictures and video are never saved or sent. Only the exercise, reps and seconds are saved.
- Exercises that can be checked now: squats and push-ups.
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
| `PUT /steps` | `{"days": [{"date", "steps"}]}`, 1 to 8 days, 0 to 100000 steps, not in the future, not older than 7 days | `{"days": [{"date", "steps"}]}`. Keeps the higher number for a day |
| `POST /checks` | `{"client_id": uuid, "exercise": "squat" or "push_up", "reps": 1 to 500, "seconds": 1 to 3600}` | 201 `Check`, saved for today. The same `client_id` again gives the same row |
| `DELETE /checks/{id}` | | 204 |

`Check` = `{"id", "exercise", "reps", "seconds", "at"}`. Both tables are in the data export and go away with the account.

## Android plugin `Steps`

| Method | Answer |
|---|---|
| `status()` | `{supported, allowed, on}` |
| `start()` | asks for permission if needed, starts counting, answers like `status()` |
| `stop()` | stops counting and removes the notification, keeps the numbers |
| `days()` | `{days: [{date, steps}]}`, the last 8 days that have a number |
| `clear()` | stops and deletes every number on the phone, used at log out and account deletion |
| event `steps` | `{date, steps}`, today's total |

## Web modules

```ts
// src/lib/steps.ts
type StepStatus = { supported: boolean; allowed: boolean; on: boolean }
// src/pose/types.ts
type Exercise = 'squat' | 'push_up'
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
