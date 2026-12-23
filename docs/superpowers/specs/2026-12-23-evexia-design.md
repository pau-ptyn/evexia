# Evexia: version 1 design

Date: 2026-12-23. "Decided" means the owner chose it. "Our call" means the builder chose it and the owner can change it.

## Why

The owner needs a portfolio project that shows full stack, automation and AI engineering work, costs ₱0, and that the owner will use. Evexia helps an adult gain or lose weight with estimated food intake and a weekly exercise calendar.

**Success:** a stranger can open a live demo and understand it. The owner can log real meals from a phone. The README reports real accuracy numbers.

**Not goals:** exact calories, medical advice, app store release, payments, social features, an AI coach, barcode scan, email.

**It fails if** it shows fake precision, invents foods, encourages unsafe weight loss, costs money, or looks like a template.

## Decided

- Name Evexia. Look: Island embroidery (`docs/design/greek/greek-5-embroidery.png`), chosen by the owner on 2026-12-23 in place of Frieze. Logo: Long jumper (`docs/design/greek/logo-1.svg`).
- User picks gain or lose, enters current and goal weight in kg.
- Camera is the main way to log food. Typing is the second.
- User picks home, home with equipment, or gym.
- Weekly plan update, daily reminder and weekly report run by themselves.
- Simple English. Private GitHub repo until the owner approves making it public.

## Approaches

1. **AI gives calories directly.** Fastest, but no source and no way to check it. Kept only as the baseline in the accuracy tests.
2. **AI names foods and amounts, our food table gives nutrition, code does the maths.** More work, but every number has a source. **Chosen.**
3. **Train our own food model.** Best control, but needs far more Filipino food photos than we have.

## What the first tests showed (2026-12-23, Gemini 3.5 Flash Lite)

Small throwaway tests, not final scores.

| Test | Result |
|---|---|
| Free key | Works. The owner's account shows 15 requests a minute and 500 a day for this model |
| One Taglish sentence | All 3 foods read correctly |
| 12 openly licensed Filipino photos, no hint | 8 of 11 main dishes named correctly. 1 request failed because the service was busy (503) |
| 8 weighed Nutrition5k meals | Total weight off by 21% on average, from 1% to 54%. True weight was inside the AI's range for 5 of 8 |
| One drawing of adobo | Called "beef stew", and the model said it was sure |

- Misses: Bicol express became plain "gata", goat caldereta became "pata tim", lechon paksiw became "nilagang baka". The right name was not among the other names either.
- The dish list did not include adobo. The prompt said the photo was from the Philippines. The model may have seen these public photos before.

So: the app never uses the model's own confidence, its gram range is too narrow, and the user always checks the meal. A busy service gets one retry, then manual search.

## Food logging

1. The phone shrinks the photo to at most 1280 px and saves it as a new JPEG, which drops location data. The server does the same again. Photos are never stored.
2. Before the first photo, the user agrees that Google may use it to improve its products and that people may review it.
3. The user may add a short hint, such as "chicken adobo".
4. The AI returns strict JSON: for each food, a name, up to 3 other possible names, and grams low / likely / high. No calories. One retry if the JSON is invalid, then manual entry.
5. Each name is matched to our food table: exact or alias match first, then text similarity and embeddings together. A weak match becomes "Choose the food". The app never creates a food by itself.
6. **Check your meal** always opens, with a search box one tap away for a wrong name. An item is marked "Not sure, please check" when any of these is true:
   - the match is weak
   - the other possible names differ from the main match by more than 20% in calories per 100 g
   - it is a mixed or sauced dish read from a photo
   Marked items must be confirmed or changed before saving.
7. Code calculates calories, protein, carbs and fat as ranges.

**Range (our call, to be tuned with the accuracy tests):** grams low to high, widened because the first test showed the AI's range is too narrow, combined with food uncertainty of 5% for USDA foods and 20% for our recipes. Once the user types the grams, only the food uncertainty remains. Sample numbers in the mockup are not from this rule.

Typing follows steps 4 to 7. Manual search follows steps 5 to 7 with no AI.

### Food table

- USDA Foundation, SR Legacy and FNDDS entries we select, about 400 foods. Public domain.
- About 40 Filipino dishes built from USDA ingredients with recipes we write, including cooked weight. Shown as "Our recipe, estimated".
- English, Filipino and Taglish aliases, and household portions such as "1 cup rice".
- Each food keeps its source and source ID. PhilFCT is not copied.

## Targets

All values and safety behaviour come from `docs/health-rules.md`. That file wins if anything here differs. Calculated by plain, tested code. The screen explains each target in one sentence.

**Weekly review (our call):**
- Aim to lose 0.25-0.5% of body weight a week, or gain 0.25-0.5%. The CDC loss rate is a ceiling, not a goal.
- Compare the average weight of the last two weeks. Change the target by 100 kcal only if the trend is outside the aim, then apply every limit again.
- With too few weigh-ins, keep the target and say why.
- When the weekly average reaches the goal, switch to maintenance and invite the user to set a new goal.
- Reject a goal in the wrong direction. For gaining, warn when the goal BMI is 25 or more, and block when the current or goal BMI is 30 or more.

**When there is no target (our call, to be careful):**

| Person | What they can use |
|---|---|
| Under 18 | No account |
| Current or past eating disorder | Exercise calendar only. No calories, food log, weight or food reminders. Suggest talking to a professional |
| Pregnant or breastfeeding | Food log without a target. No automatic exercise plan |
| Condition or medicine in rule 2 | Food log only, until they confirm they spoke to a doctor |

Health answers can be edited. A new restriction removes the target at once.

For losing weight, Today says "Aim to stay around" the target plus or minus 100 kcal, never below the safe minimum and never above maintenance. The minimum is not drawn as a goal, and eating less is not praised. Going over is shown calmly, with no red alarm and no advice to skip meals or exercise it off.

## Exercise

- About 60 exercises selected from free-exercise-db (text only, no pictures), each tagged with place, equipment, muscle group, level and one of ten figure poses: push, press, pull, squat, hinge, lunge, core, walk, stretch, rest.
- The planner uses fixed rules: place, 2 to 6 days a week, beginner or intermediate. At least one rest day. No same main muscle group on back-to-back days.
- States: done, missed, today, rest, upcoming. A day becomes missed after midnight in Manila. Missed work is not added on top of later days. A day can be moved within its week.
- After two fully completed weeks, reps or time rise by one small step.
- Only walking and other cardio count toward WHO's 150 minutes. Strength is shown separately as "x of 2 days". Plans include walking, but beginners are not pushed to 150 at the start.
- Only the current week is a saved plan, made at setup and then each Sunday for the next week. Later days show the usual pattern as "expected" and cannot be tapped.

## Screens

Welcome, sign up, log in, health questions, setup, Today, take photo or type, Check your meal, Calendar, Progress, Settings (goal and exercise choices, health answers, password, Telegram, photo consent, download my data, log out, delete account), About the estimates.

**Look:** follow Island embroidery for colour, type, texture and drawings. Figures are reusable SVG parts with stitched, half stitched, unpicked and dashed states. Labels always carry the meaning, so colour is never the only signal. Motion is only one paint stroke when a day is marked done, and it is off for people who prefer less motion. Phone first; on wide screens the frieze gets wider and content stays readable.

Every screen has loading, empty, offline and error states. When the server is waking up, say so.

## Automation

GitHub Actions runs `python -m app.jobs.<name>`. All dates use Asia/Manila in version 1.

| Job | Time in Manila | What it does |
|---|---|---|
| Morning reminder | about 7:17 daily | Today's exercise |
| Night reminder | about 20:17 daily | Only if no food is logged that day |
| Weekly update | about 00:17 Monday, sent without a sound | Reviews the target, creates next week's plan, sends the report |

- GitHub may run jobs late, so messages do not promise an exact time.
- `job_runs` has a unique key of job, user and date, so a rerun cannot send twice.
- One user's failure does not stop the others.
- Logs show counts and internal error types only. Never names, weights, food or Telegram IDs.
- Telegram is opt in, linked with a one-time code. The report includes weight, so the user is told this first. Without Telegram, the report appears inside the app.

## Tech

React, TypeScript, Vite on Vercel. FastAPI, SQLAlchemy, Alembic on Render. Neon Postgres with pgvector. Gemini 3.5 Flash Lite for reading and Gemini Embedding 2 for search, behind one interface with a fake version for tests. Python 3.13.

**Main tables:** users, sessions, invites, profiles, targets, weigh_ins, foods, food_aliases, food_portions, meals, meal_items, exercises, plan_weeks, plan_days, plan_items, telegram_links, reports, job_runs, ai_usage.

Saved meals copy the nutrition values used, so later food table changes do not change history.

## Security and privacy

- Argon2 passwords. Random session token, stored only as a hash, in an HttpOnly, Secure, SameSite=Lax cookie. Origin check on every change. Login attempts limited.
- Every query is limited to the signed-in user. Tests try to read another user's data.
- The AI receives only the photo or food text and the hint. Never name, email, weight or health answers.
- Health answers are stored only as needed: which safety rule applies, not free text.
- Sign up shows a one-time recovery code, stored only as a hash. A reset ends all sessions. The owner can also create a short-lived reset link with a command.
- Delete account removes all of the user's rows.
- Keys live in `.env` locally and in host settings online. The current Gemini key was pasted in a chat, so it **must be replaced before going live**.

## Free limits

- 10 food reads per user per day and 240 for the whole app per day (our call; with one retry each it stays under Google's free 500). After that, manual search still works.
- Sign up needs an invite code. Google's terms do not allow the free tier for users in the EU, UK or Switzerland, so invites are not given there.
- The public demo is a read-only sample account with saved results. It makes no AI calls.
- If any service asks for a card, stop and tell the owner.

## Accuracy tests

The owner has no time to photograph or weigh meals, so public data is used. There are three separate results, never one combined score:

1. **Naming Filipino dishes:** at least 30 openly licensed photos from Wikimedia Commons. Reports correct dish, extra foods, dishes missing from our table, and how often a wrong dish was **not** marked "please check".
2. **Weights and nutrition:** at least 30 weighed meals from Nutrition5k (CC BY 4.0, United States cafeteria food). Reports error in grams, calories and protein, and how often the true value is inside the range. Compared with asking the AI for calories directly.
3. **Typed meals:** about 60 English and Taglish entries that we write.

- The README must say: **calorie accuracy for Filipino meals was not measured.**
- Keep the source, author and licence of every photo. Check each label by eye.
- A tuning set and a final set are kept apart. The final set is run only for reported results. The photos in the first tests belong to the tuning set.
- Results show the model, date and number of samples. No target score is claimed before measuring.
- GitHub tests replay saved AI answers. Live runs are started by hand.

## Testing

- pytest for targets, safety rules, ranges, matching, planner, jobs and access control. Database tests use Postgres with pgvector in GitHub Actions and a separate Neon branch on the laptop, because Docker is not installed.
- Vitest for screens, Playwright for the full journey in gain and lose.
- Shown to the owner in the Android emulator's Chrome (`CalcuPaytor_Phone`), using sample photos. Real camera is checked on a phone over HTTPS.

## Left to the builder

File layout inside each folder, component names, small wording, exact match thresholds before tuning, and which USDA foods and exercises to select within the counts above.

## Not verified yet

- How well the model reads everyday phone photos of Filipino meals, including adobo. The small test passed the "at least half right" check, so camera logging can be built.
- Whether Vercel's rewrite passes our photo size and cookies correctly. Test early.
- Whether Render and Vercel sign up without a card.
