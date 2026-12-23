# Evexia

<img src="frontend/public/icon-192.png" width="96" alt="Evexia logo: a long jumper in embroidery style">

A phone app for adults who want to gain or lose weight. You take a photo of your food and get estimated calories and protein. You also get a weekly exercise plan for home or the gym. The app can count some exercises with the camera, and the Android app can count your steps. It knows many Filipino dishes.

> **Results are estimates, not medical advice.** No health professional has checked the rules in this app. Calorie accuracy for Filipino meals was not measured. See [Accuracy](#accuracy).

## Status

- **Not live yet.** There is no public link to try.
- The web version runs on a local computer.
- The Android app is still being tested. There is no file to download yet.
- Step counting and the exercise check are new. **Neither has been tried on a real phone yet.**
- The accuracy numbers below are practice results. The final test has not been run.

## What it does

- **Food photo:** take or choose a photo. The app lists the foods it sees and you check them before saving.
- **Typed meal:** write what you ate in English, Filipino or both, such as "1 cup kanin, adobong manok, 1 itlog".
- **Search:** choose foods by hand, with no AI reading.
- **Daily target:** calories and protein, with one sentence that says why.
- **Exercise calendar:** a weekly plan for home, home with equipment, or the gym, 2 to 6 days a week. You can mark a workout done or move it to a rest day.
- **Exercise check with the camera:** it counts squats and push-ups, and times planks and side planks. See [Steps and exercise check](#steps-and-exercise-check).
- **Steps, only in the Android app:** your steps today, counted by the phone's own step sensor.
- **Progress:** your weight over time, your exercise this week and a weekly report.
- **Points and badges:** saved steps and camera checks give points, up to 20 a day and 100 a week. Weight and food never do. A person can ask for a small reward. The owner decides and pays by hand, and the app never sends money. This is new, and cheating is possible. See [docs/rewards.md](docs/rewards.md).
- **Weekly review:** the target can change by up to 100 kcal, at most once every 14 days. A safety limit can make the change larger, and the app then says so. It needs at least 4 weigh-ins in each of the last two weeks.
- **Telegram, if you want it:** a morning exercise message, a night food reminder and the weekly report. The code is ready, but it needs a bot and the live site.

There is also a read-only sample account with made-up data.

## Screenshots

These pictures are from a test with made-up data. They were made before steps and the exercise check were added.

| Welcome | Goal | Your plan |
|---|---|---|
| <img src="docs/screenshots/welcome.png" width="170" alt="Welcome screen"> | <img src="docs/screenshots/goal.png" width="170" alt="Choose a goal screen"> | <img src="docs/screenshots/your-plan.png" width="170" alt="Your plan screen"> |

| Today | Food photo | Check your meal |
|---|---|---|
| <img src="docs/screenshots/today.png" width="170" alt="Today screen"> | <img src="docs/screenshots/photo.png" width="170" alt="Food photo screen"> | <img src="docs/screenshots/check-meal.png" width="170" alt="Check your meal screen"> |

| Calendar | Progress | Settings |
|---|---|---|
| <img src="docs/screenshots/calendar.png" width="170" alt="Calendar screen"> | <img src="docs/screenshots/progress.png" width="170" alt="Progress screen"> | <img src="docs/screenshots/settings.png" width="170" alt="Settings screen"> |

The look is hand-drawn Greek island embroidery, made in SVG. The people, birds, plates and food are all drawn in code, with stitches. A finished workout is fully stitched. A missed one has its stitches taken out.

Each of the 66 exercises in the app has its own embroidery drawing. They are in `frontend/src/art/bodies`.

## How the AI part works

The AI only names the foods and guesses the grams. It never gives the calories.

1. The phone makes the photo smaller. The server makes a new, smaller copy and removes hidden data, such as the place.
2. Google Gemini returns a list. Each food has a name, up to 3 other possible names, and low, likely and high grams.
3. Our code looks for each name in our own food table of 693 foods. It tries exact names first, then similar words and similar meaning. It never makes up a new food.
4. Our code calculates calories, protein, carbs and fat as a range. The range is wider for photos and for our own recipes.
5. You check the list. A food marked "Not sure, please check" must be confirmed or changed before you can save.

A food is marked when the match is weak, when it could be another food with quite different calories, or when it is a mixed dish read from a photo. The app does not use the AI's own confidence. In an early test, the AI was sure about a wrong answer.

If the AI is busy or the daily limit is reached, you can still search by hand. The limit is 10 reads a day for each person and 240 for the whole app.

## Steps and exercise check

Both are your choice. They never change your calorie target and never add food calories. There is no step goal.

**Steps**

- The Android app reads the phone's own step sensor. A phone with no step sensor cannot count, and the app says so. The website cannot count steps.
- It counts steps only. It does not tell walking from running.
- It is made to keep counting while you use other apps or the screen is off. Android shows a notification during that time.
- Some steps are left out when the app cannot know their day, such as when the phone was off over midnight.

**Exercise check**

1. You choose squats, push-ups, plank or side plank, and put the phone down so the camera sees your whole body.
2. MediaPipe Pose Landmarker, made by Google, finds 33 body points in the live picture. This happens on your device.
3. Our code uses the points to count squats and push-ups.
4. For planks, a timer runs only while the body is in the position. It pauses when you leave the position or the picture.
5. You press Save to keep the result. The video is never uploaded or saved.

It does not check if your form is right or if you move safely. It does not mark your workout as done.

**What was tested, and what was not**

- We have not measured how accurate the step counts, rep counts or plank times are.
- The limits for counting were set with common practice and made-up skeletons, not with a group of real people.
- The browser tests use one real clip of a squat in place of the camera. They check that squats are counted from it, but not that the number is exact.
- Counting push-ups and timing planks were tested only with made-up skeletons. The clip is also used to check that the plank timer does not run during squats.
- A video of another person in front of the camera can fool the plank timer.

## Accuracy

**These are practice results, not final scores.** They come from the meals we used to improve the app. A separate set is kept for one final test. All results are from before the user corrects anything. Model: Gemini 3.5 Flash Lite, December 23, 2026.

**Naming the food**

| | Typed meals, second round | Filipino photos, first round |
|---|---|---|
| Entries | 29 | 25 |
| Main dish right | 27 of 27 that are in our table | **15 of 25** |
| Main dish right or in the choices | not listed for this round | 21 of 25 |
| Foods found | 56 of 57 | 20 of 32 |
| Marked "please check" | 11 of 56 | 36 of 42 |
| Wrong and not marked | 0 of 56 | 0 of 42 |

**Photos of 25 weighed meals, first round**

| | Average error | Too high or low | True value inside our range |
|---|---|---|---|
| Grams | 33% | 31% too low | 21 of 25 |
| Calories | 28% (108 kcal) | 10% too low | 23 of 25 |
| Protein | 32% (9 g) | 20% too low | 21 of 25 |

What is weak:

- **Calorie accuracy for Filipino meals was not measured.** The Filipino photos have no weights, so they only test names.
- **Our own Filipino dishes probably have too many calories.** We compared 65 of the 172 with a published value, some of them canned or only similar dishes. The middle difference is 24%, and ours was higher in 49 of 65. The recipes are our estimates. No dish was cooked and weighed. The other 107 have no fair comparison.
- **Photos of Filipino dishes are often named wrong.** The main dish was wrong in 10 of 25.
- **The ranges are very wide.** A 400 kcal meal is usually shown as about 200 to 700. This is partly why the true value is often inside.
- **Our way was not more accurate than asking the AI for calories directly.** That gave a 27% error, and ours gave 28%. What our way adds is a source for each number and a range.
- **Most photo foods are marked "please check"**, so the mark does not say much yet.
- The weighed meals are cafeteria food from the United States, photographed from above by a fixed camera.
- The samples are small. The typed meals were written by us and were also used to fix problems, so new meals may do worse.
- **Newer AI instructions did not help with photos.** On the same 25 Filipino photos the main dish was right in 16, against 15 before. The right dish was suggested or in the choices in 20, against 22 before. These differences are too small to mean anything.
- The weighed meals were not read again with the latest AI instructions. The old answers with today's food table give 26% error for calories, 30% for protein and 33% for grams. This is no real difference for calories.

The method, error margins and all results are in [evals/README.md](evals/README.md).

## Safety rules

The targets come from fixed formulas in tested code, not from AI. The rules and their sources are in [docs/health-rules.md](docs/health-rules.md).

- Only for adults 18 and older.
- No target during pregnancy or breastfeeding.
- With a current or past eating disorder, the app does not show calories, food, weight, steps or the exercise check. Only the exercise plan can stay.
- With a very low weight (BMI below 16), there is no target and no exercise plan, and the app asks you to see a doctor.
- After a fast weight loss, the app asks you to see a doctor and does not lower the target in that review.
- With a health condition or regular medicine, there is no target until you say you talked to a doctor.
- No protein target with kidney disease.
- No weight loss plan if your weight or your goal is in the underweight range (BMI below 18.5). No weight gain plan if it is in the obese range (BMI 30 or more).
- The daily target is never below 1,200 kcal for women or 1,500 kcal for men.
- The largest planned cut is 500 kcal or 20% of your daily need, whichever is smaller.

The app depends on honest answers. It cannot check them.

## Privacy

- Food photos and typed meals go to Google Gemini only after you agree. You can turn this off in Settings.
- The app uses Google's free plan. **Google may use the photos and text to improve its products, and people may review them.**
- Your email, weight and health answers are not sent to Google. The app does not ask for your name.
- Evexia does not keep your photos.
- The exercise check does not send or save video or pictures. It saves the exercise, the reps or time, and when you did it, only after you press Save.
- MediaPipe's own notice says it sends Google figures about its speed and use, but not pictures or video. Our code blocks this. We have not confirmed on a real phone that nothing is sent, so the app's terms say that it may happen.
- Step counting is off until you turn it on. One total for each day is saved to your account. You can delete your steps in Settings.
- Passwords and recovery codes are stored only as hashes.
- You can download your data or delete your account in Settings.
- The person who runs Evexia can see what is in the database. The app says this in its terms.
- A reward request saves the amount and up to 28 days of steps, exercise and points. The owner sees them with the person's email address, and can get them by email through Resend. The picture of the payment QR code is not in the email, and is deleted when the request is decided or removed.
- A new account needs an invite code that works once.

## How it is built

```
Android app (Capacitor) --\
                           >-- API (FastAPI) --> Postgres with pgvector
Web app (React) ----------/        |
                                   |--> Google Gemini: food names and grams only
                                   |--> Food table and code: calories and ranges

Timed jobs (GitHub Actions) --> same database --> Telegram messages
```

- **Screens:** React, TypeScript and Vite. The Android app uses the same screens.
- **Exercise check:** MediaPipe Pose Landmarker (Lite), in the browser or the app.
- **Steps:** a small Java plugin in the Android app.
- **Server:** Python 3.13, FastAPI, SQLAlchemy and Alembic.
- **Database:** Postgres. pgvector helps find foods with a similar meaning.
- **Timed jobs:** morning, night and weekly. They do nothing until a live database is set up.
- **Planned hosting:** free plans on Vercel, Render and Neon. The steps are in [docs/going-live.md](docs/going-live.md).

```
frontend/   Screens and drawings
mobile/     Android app that packs the same screens
backend/    API, health rules, exercise planner, timed jobs and food data
evals/      Accuracy tests
docs/       Health rules, rewards guide, design and steps for going live
```

## Run it on a computer

You need Python 3.13 and Node.js 24. The commands are for Windows PowerShell. You do not need to install Postgres. A private copy starts by itself in `backend/.pg`.

**1. Settings.** In the main folder:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

This does not replace a `.env` you already have. Open `.env` and put your own Gemini API key after `GEMINI_API_KEY=`. If you have no key, leave it empty.

**2. Server.** The first time:

```powershell
cd backend
py -3.13 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -c constraints.txt -e ".[dev]"
alembic upgrade head
python -m app.foods.seed
python -m app.exercise.seed
python -m app.demo
python -m app.auth.cli invite
```

The last command prints an invite code for a new account. Then start the server:

```powershell
uvicorn app.main:app
```

With no key, run `$env:READER = "fake"` before this command. Every photo then gives the same sample meal.

The weekly review and report are made by a timed job. To run it by hand, use `python -m app.jobs.weekly`.

**3. Web app.** In a second terminal, from the main folder:

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

**4. Android app.** This part is still being tested, so the steps may change. You need Android Studio, a running emulator with Android 8 or newer, and the server from step 2. Install the `frontend` packages first. From the main folder:

```powershell
cd mobile
npm install
$env:VITE_API_URL = "http://localhost:8000"
npm run sync
adb reverse tcp:8000 tcp:8000
cd android
.\gradlew.bat installDebug
```

`adb reverse` lets the emulator reach the server on your computer.

## Test it

```powershell
# in backend, with .venv active
python -m pytest -q . ../evals/tests
ruff check . ../evals --config pyproject.toml

# in frontend
npm test            # screens and drawings
npm run lint
npm run e2e         # full use in Google Chrome

# in mobile/android
.\gradlew.bat testDebugUnitTest   # step sums
```

- **Server tests** cover the health rules, food matching, ranges, exercise plans, accounts, timed jobs, and that one user cannot open another user's data.
- **Browser tests** go through sign up, a meal and a workout, for both gain and lose. They use a fake food reader, so they do not call Google. They also try the exercise check with a real squat clip in place of the camera.
- **Step tests** cover the sums for each day. They do not use a real step sensor.
- **GitHub Actions** is set to run the server tests, screen tests, code checks and web build on each pull request and each push to `main`. When the matching files change, it is also set to run the browser tests and a test build of the Android app. The Android build worked in its first run on GitHub. The browser tests failed in their first run there. A fix is written, but it has not run on GitHub yet.

To see the accuracy results again from saved answers, run this in the main folder. It needs the filled food table from step 2.

```powershell
backend\.venv\Scripts\python evals/run.py --set text --part tuning
```

Use `filipino` or `n5k` in place of `text` for the other sets.

## Known limits

- It needs internet. It does not work offline.
- Filipino dishes use our own recipes and assumed cooked weights. Nobody measured them, and your cooking can differ.
- We could not confirm how accurate the calorie formula is for Filipinos.
- All dates use Philippine time.
- Step, rep and plank numbers can be wrong. See [Steps and exercise check](#steps-and-exercise-check).
- The exercise check knows only squats, push-ups, planks and side planks.
- The app text is in simple English only.
- Free hosting can be slow to wake up after a quiet time.
- Google's free plan does not allow users in the EU, the UK or Switzerland, so invites are not for people there.

## Data and licences

| What | Source | Licence |
|---|---|---|
| 521 foods | [USDA FoodData Central](https://fdc.nal.usda.gov/) (SR Legacy and FNDDS) | Public domain |
| 172 recipes, mostly Filipino dishes | Written for this app, using USDA ingredients | Part of this project |
| Exercises | [free-exercise-db](https://github.com/yuhonas/free-exercise-db), text rewritten, no pictures used | Public domain (Unlicense) |
| Weighed meals for testing | [Nutrition5k](https://github.com/google-research-datasets/Nutrition5k), Google Research | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Filipino food photos for testing | Wikimedia Commons | Different for each photo, listed in `evals/data/filipino.json` |
| Body tracking | [MediaPipe](https://github.com/google-ai-edge/mediapipe) Pose Landmarker Lite and `@mediapipe/tasks-vision`, Google. Details in [THIRD_PARTY.md](frontend/public/pose/THIRD_PARTY.md) | [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) |
| Squat clip for testing | [Bodyweight Squats.gif](https://commons.wikimedia.org/wiki/File:Bodyweight_Squats.gif) by Danielflefil, Wikimedia Commons. Fewer frames and a smaller picture, see [the notes](frontend/e2e/media/README.md) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0), also for our copy |
| Cabin font | [The Cabin Project Authors](https://github.com/impallari/Cabin) | SIL Open Font License 1.1 |
| Commissioner font, only in old design pages | [The Commissioner Project Authors](https://github.com/kosbarts/Commissioner) | [SIL Open Font License 1.1](docs/design/greek/Commissioner-OFL.txt) |

The food test photos are not stored in this repo. The squat clip is not either, because it shows a real person. Without it, the browser tests of the camera are skipped. Nutrition5k is from Thames et al., "Nutrition5k: Towards Automatic Nutritional Understanding of Generic Food", CVPR 2021.

Evexia is an independent hobby project. It is not connected to or approved by any of these sources.
