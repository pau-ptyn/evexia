# Privacy notes

Checked by reading the code on 2026-12-23. Nothing was tested on a real phone for this. This is not legal advice. No lawyer has read it. The text people agree to is in `frontend/src/lib/terms.ts`, now version 4 (`2026-12-24.1`). Rewards were added on 2026-12-24.

## What is collected

"Account" means our database. Everything there is deleted with the account, and there is no automatic deletion before that, unless the table says so.

| What | Why | Where | How long | How to delete |
|---|---|---|---|---|
| Email, scrambled password and recovery code | To log in | Account | Until the account is deleted | Delete the account |
| Terms version, the time of agreeing, and the time of the yes to Google | To show what the person agreed to | Account | Same. The Google time goes when it is turned off | Same |
| Birth date, sex, height, goal, start weight, health answers, exercise answers | Safety limits, the target and the plan | Account | Same. Can be changed | Same |
| Weights, meals, targets, plans, finished workouts, reports | The main features | Account | Same | Same. A meal can also be removed alone |
| **Steps: one total for each day** | To show daily steps | Phone, then account | Phone: up to 8 days. After turning off, the last numbers stay. Account: until deleted | "Delete my steps" in Settings, or delete the account. Log out clears only the phone |
| When the steps were last deleted | So a phone cannot send deleted steps again | Account | Until the account is deleted | Delete the account |
| **Camera check: exercise, reps, seconds, date and time** | To show what was done | Account, only after Save | Until deleted | One result, only on the same day in the app. Later only with the account |
| **Camera picture and body points** | To count reps or time a plank | Memory of the phone only | Only while they are being read | Nothing is saved |
| **Reward request: amount, points, status, dates, the reason, and the last 28 days with points (steps, exercise, points)** | So the owner can check it before paying | Account | Until the account is deleted, also after the steps are deleted | Delete the account |
| **Picture of the GCash or MariBank QR code** | So the owner can pay | Account | Until the request is paid, refused or removed | Remove the request, or delete the account |
| Food photos, photo hints and typed meals | To name the foods | Sent through our server to Google Gemini after a separate yes. Our server does not save them | Google's own rules | Turn it off in Settings. This does not remove what Google already has |
| Food photo taken in the Android app | The camera app needs a file | The app's own folder on the phone. Never the gallery | About 10 minutes, or until the app is opened the next time if Android ended it before that | Goes by itself (`OldFiles.java`) |
| Downloaded data file in the Android app | To share it | The app's cache on the phone | The same as the photo | Goes by itself. Copies that the person shared stay |
| How many times food was read each day | Daily limit | Account | Until the account is deleted | Delete the account |
| Telegram chat number | Reminders and reports | Account and Telegram | Until unlinked | Unlink in Settings, or send /stop. Old messages stay in Telegram |
| Which reminders and reports were sent, and when | To not send twice | Account | Until the account is deleted | Delete the account |
| Scrambled email and internet address of failed logins. The address also when the sample account is opened | To stop password guessing | Our database | Counts for 15 minutes. Removed at the next failed login, or opening of the sample account, by anyone after that, so it can stay longer | Goes by itself |
| Login cookie | To stay logged in | Browser or app | Up to 30 days. Sample account: 1 day | Log out |
| Answers before sign up, and a meal that is not saved yet | To not lose them | This browser tab | Until saved, log out, or the tab is closed | Close the tab |

A plank has a time and no reps. The `reps` field is empty, and the database refuses a plank with reps.

## Who receives data

The server is live on Render and Neon. The website (Vercel) and the daily jobs (GitHub) are still a plan in `docs/going-live.md`.

| Who | What |
|---|---|
| Google Gemini, free plan | The food photo (made small, without place data), the hint, and typed meals. Sometimes a food name that was read is sent again to find similar foods. We add no name, email, weight or health answers. Steps and camera checks are never sent |
| Telegram | The chat number and the messages. The weekly report can have the average weight, calories, protein and workouts done |
| Resend, only if the owner sets it up | One email to the owner for each reward request: the person's email address, amount, points and the days with points. Never the QR picture. Deleting the account does not remove sent emails |
| Neon | The database, with everything in "Account" |
| Render, behind Cloudflare | Runs the server. All requests pass through it |
| Vercel | Runs the website and passes its requests to Render |
| GitHub | Runs the daily and weekly jobs, which read the database. Their logs show only counts |

The person who runs Evexia is able to see the database. The hosting companies may keep safety copies for a while. How long is **not confirmed**.

## Download and delete

- The download has every table with the person's data, also steps and camera checks. It leaves out the scrambled password and codes, login sessions, reset links and failed logins. Steps that are only on the phone are not in it.
- Deleting the account removes all its rows. Scrambled failed logins are not linked to the account and go as the table says.
- Deleting the account in the app also stops counting and clears the phone. If it is deleted on the website, the phone stops counting the next time Evexia opens there with internet. Its last days (up to 8) stay on that phone until the app is removed or another person logs in.

## Steps

- Off until the person turns them on. Android 10 and newer also ask for the physical activity permission.
- Counting goes on when Evexia is closed, the screen is off, or the phone starts again. Android shows a notification, but not if the person refused notifications.
- Turning it off stops counting but keeps the saved numbers.
- If a login ends by itself, counting stops the next time Evexia opens. The numbers stay on the phone. They are sent only to the same person's account.
- New health answers that hide steps also stop counting, the next time the app is open.
- The app has no location permission.
- Android backup is off for the app, and the step file is also left out of a move to a new phone.
- "Delete my steps" in the app deletes them on the phone and in the account.
- On the website, it deletes the account's steps. The server then refuses steps that a phone counted before that (`steps_deleted`), so they do not come back. The phone deletes its own numbers the next time Evexia opens there.
- When health answers hide steps, the button is under "Your data" in Settings.
- When health answers hide camera results, the person cannot remove one alone. They go with the account.

## Points and rewards

- Points and badges are worked out from saved steps and camera checks each time. They are not stored, except the points in a reward request.
- Weight, food and health answers are never in a request.
- The QR picture is made again as a new JPEG, so hidden data such as the place is gone. It is never sent to Google or by email. It is not in the data download.
- Only the owner's account can open the proof and the QR picture.

## Camera check

- The camera opens without sound, only for the check, and closes when the app is hidden.
- The pictures are read by MediaPipe on the phone. The code has no step that saves or sends them.
- The result is sent only when the person presses Save.

## MediaPipe and Google

- MediaPipe's notice (`frontend/node_modules/@mediapipe/tasks-vision/NOTICE`, 5 June 2026) says it sends Google figures about speed and use, but not pictures or video. It says the app must get informed consent where the law requires it.
- A MediaPipe developer [said there will be no setting to turn this off](https://github.com/google-ai-edge/mediapipe/issues/6291). They suggested blocking the address or building MediaPipe from source.
- Version 1.5.0 collects the figures and tries to send them to `odml.pa.googleapis.com` once a minute, with the normal `fetch`.
- `frontend/src/pose/camera.worker.ts`, lines 10 to 16, replaces `fetch` in the worker and refuses every address that is not our own. MediaPipe runs only in this worker, so by reading the code these figures are blocked.
- **Not confirmed on a real phone.** The test in `frontend/e2e/pose.spec.ts` looks for requests to other addresses, but it can end before the first minute, so it does not prove this. Watch for more than one minute.
- The sentence is controlled by `MEDIAPIPE_SENDS_USAGE` in `frontend/src/lib/terms.ts`. It is on, so the terms say that MediaPipe is made to send these figures, that Evexia blocks this, and that it is not yet proven on every phone. Turn it off only after a test on a real phone shows that nothing is sent, and change the terms version again.

## Consent

- Steps and reps are health-related data of a known person. The Philippine [Data Privacy Act](https://lawphil.net/statutes/repacts/ra2012/ra_10173_2012.html) treats health data as sensitive. The careful way is a clear yes, for each purpose, before collecting.
- New accounts agree to the current terms before sign up.
- Older accounts are asked to agree to the new terms before they turn on steps or use the camera check. The server also refuses new steps and checks until then (`terms_needed`). They can use the rest of Evexia without agreeing again.
- The sample account agrees to nothing and saves nothing.
- A change of any text in `TERMS_TEXT` needs a new `TERMS` in `frontend/src/lib/terms.ts` and `backend/app/auth/service.py`, and a new `versionText`. This also counts for `WARNING` in `frontend/src/lib/health.ts`, because the terms use it.

## Not confirmed

- Whether daily steps and reps are legally "health data" in the Philippines.
- Whether the app must be registered with the National Privacy Commission.
- Whether agreeing to the terms is enough consent for steps, the camera and MediaPipe, or if each needs its own yes.
- Whether steps must be deleted after some time if the person stops using the app.
