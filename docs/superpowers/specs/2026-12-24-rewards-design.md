# Points, badges and rewards: design

**Why.** The owner wants to reward real exercise: points and badges first, then a request for ₱50, ₱100 or ₱200, then a payment that the owner makes by hand. The owner is the only user for now.

**Never.** The app never sends money. No points for weight, weight change, food, calories or "Mark as done". No streaks and no loss for resting, because rest days are healthy.

## Approach

Points are worked out from the saved camera checks and step days each time. There is no table of points, so nobody can write points, and deleting steps or a check also removes its points. A ledger was the other way: faster for many users, but it can disagree with the data it came from.

## Points (`backend/app/rewards/points.py`)

| Source, per Manila day | Points | Most a day |
|---|---|---|
| Steps | 1 for each full 1,000 | 8 |
| Squats and push-ups | 1 for each full 5 reps of the day together. In one check, no more reps count than seconds | together 12 |
| Plank and side plank | 1 for each full 15 seconds of the day together | together 12 |

At most 20 a day and 100 a week, Monday to Sunday. Five full days fill a week, so there is no reason to train every day. When a week is full, later days of that week give 0.

`spent` = points of requests that are `asked` or `paid`. `available = max(0, earned - spent)`.

## Badges

In this order. `have` is never more than `need`. `earned_on` is the date it was reached, or null.

| id | name | text | need |
|---|---|---|---|
| first_check | First stitch | Save your first camera check | 1 |
| squats_100 | Strong legs | 100 squats in all | 100 |
| push_ups_100 | Strong arms | 100 push-ups in all | 100 |
| plank_60 | Steady ship | Hold one plank for 1 minute | 60 |
| steps_5000 | Good walk | 5,000 steps in one day | 5000 |
| steps_100000 | Long road | 100,000 steps in all | 100000 |
| active_10 | Ten good days | 10 days with a point | 10 |
| points_500 | Full cloth | 500 points in all | 500 |

For plank_60, side planks count too. Reps use the same limit as points.

## Rewards and requests

500 points = ₱50, 1,000 = ₱100, 2,000 = ₱200. `rewards_month_pesos` (setting, default 200) is the most that can be `asked` or `paid` in one Manila month for the whole app, counted by `asked_at`. It protects the owner's money.

Table `reward_requests`: `id`, `user_id`, `client_id`, `pesos` (50, 100, 200), `points`, `status` (asked, paid, refused, cancelled), `asked_at`, `decided_at`, `note` (at most 200 letters, the reason), `proof` (JSON), `qr` (bytes, null), `emailed_at`. Unique (user_id, client_id). Partial unique index: one `asked` for each user. When a request is no longer `asked`, `qr` becomes null in the same change; a check constraint holds this.

`proof` = `{"earned","spent_before","days":[{"date","steps","squats","push_ups","plank_seconds","points"}]}` for the last 28 days with a point, newest first. No weight, food or health answers.

**Who.** `access.activity`, terms agreed, not the sample account. The sample account sees points and badges but cannot ask. Removing your own request and seeing your old ones always works.

**Owner.** The setting `OWNER_EMAIL` (empty by default) names the account that decides, and the address that gets the email. Empty means that nobody can ask: `can_request` is false. Compare in lower case.

## API (all under `/api/rewards`)

`GET ""` (403 `not_available` without activity access):

```
{"points": {"earned","spent","available",
            "today": {"steps","exercise","total"}, "week": {"total"}},   # after the limits
 "rules": {"steps_per_point":1000,"reps_per_point":5,"seconds_per_point":15,
           "steps_max":8,"exercise_max":12,"day_max":20,"week_max":100},
 "badges": [{"id","name","text","have","need","earned_on"}],
 "rewards": [{"pesos","points","enough"}],
 "can_request": bool, "why_not": str|null,
 "requests": [{"id","pesos","points","status","asked_at","decided_at","note"}]}   # newest first
```

`today.total` can be lower than steps + exercise when the week is full. `can_request` is false for the sample account, no owner, old terms, an open request or a full month; `why_not` is one plain sentence. Too few points is not in `why_not`: that is `enough`.

- `POST /requests` multipart: `photo` (picture of the person's GCash or MariBank QR code), `pesos`, `client_id`. 201 `{"request": ...}`. The same `client_id` again gives the first one. Errors: 403 `demo_read_only`, `not_available`, `terms_needed`; 409 `request_open`, `too_many_requests` (5 a day, because each one sends an email), `not_enough_points`, `month_full`, `no_owner`; 413 and 422 for the picture as for food photos. The picture goes through `ai.photo.clean` and is never sent to Google. Lock so that two requests at once cannot pass a limit.
- `DELETE /requests/{id}` 204: only the person's own, only while `asked`, becomes `cancelled`. 404 `request_not_found`, 409 `already_decided`.
- `GET /owner` `{"requests": [the same fields + "email","proof","emailed_at","has_qr"]}`, `asked` first, then newest, at most 50.
- `GET /owner/{id}/qr` the JPEG, `Cache-Control: no-store`.
- `POST /owner/{id}` `{"decision":"paid"|"refused","note":str|null}` gives `{"request": owner fields}`. Refused needs a note. `paid` also works for a `cancelled` request, because the person can remove it just after the money was sent. 409 `already_decided`.
- Everything under `/owner` gives 404 `not_found` for anybody else, so its existence is not shown.

`/auth/me` also gives `is_owner`.

## Email (`backend/app/rewards/mail.py`)

Render's free plan blocks SMTP, so Resend's HTTPS API is used: settings `RESEND_API_KEY` (empty: no email) and `MAIL_FROM` (default `Evexia <onboarding@resend.dev>`). `send_request(request, email) -> bool` sends plain text to `OWNER_EMAIL` after the request is saved, in a background task with its own database session, and then sets `emailed_at`. A failure never breaks the request and logs only the kind of error. The email holds the amount, points, who asked and the 28-day table. It never holds the QR code. It says: open Evexia, Settings, Reward requests.

## Screens

- `/rewards` (`screens/Rewards.tsx`), opened from Today and Progress. Points you can use, today and this week with the limits, badges, the three rewards, your requests, and a short "How points work". Asking: choose the amount, choose the QR picture, see it, press "Ask for ₱100". Say that a person checks it and pays by hand.
- Settings, "Reward requests" (`settings/RewardRequests.tsx`), only when `is_owner`. Each open request: amount, who, the days, "Show the QR code", "I paid it", "Refuse" with a reason. Say that Evexia sends no money.
- Write the peso sign as U+20B1 followed by the number.
- Same look as now: Island embroidery, our own drawings, no stock icons, simple English, large targets, text at 200 percent, 360 px wide.

## Terms

New section "Points and rewards" and the QR code in "What we store". The version becomes `2026-12-24.1`. At most 800 words. Points are not money, can change or stop, a request can be refused, the QR picture is deleted when the request is decided or cancelled, the owner sees the request and proof, the email passes through Resend.
