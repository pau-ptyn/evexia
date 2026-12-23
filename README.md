# Evexia

<img src="frontend/public/icon-192.png" width="96" alt="Evexia logo: a long jumper in embroidery style">

A phone app for adults who want to gain or lose weight. You take a photo of your food and get estimated calories and protein. You also get a weekly exercise plan for home or the gym. It knows many Filipino dishes.

> **Results are estimates, not medical advice.** No health professional has checked the rules in this app. Calorie accuracy for Filipino meals was not measured. See [Accuracy](#accuracy).

## Status

- **Not live yet.** There is no public link to try.
- The web version runs on a local computer.
- The Android app is still being tested. There is no file to download yet.
- The accuracy numbers below are practice results. The final test has not been run.

## What it does

- **Food photo:** take or choose a photo. The app lists the foods it sees and you check them before saving.
- **Typed meal:** write what you ate in English, Filipino or both, such as "1 cup kanin, adobong manok, 1 itlog".
- **Search:** choose foods by hand, with no AI reading.
- **Daily target:** calories and protein, with one sentence that says why.
- **Exercise calendar:** a weekly plan for home, home with equipment, or the gym, 2 to 6 days a week. You can mark a workout done or move it to a rest day.
- **Progress:** your weight over time, your exercise this week and a weekly report.
- **Weekly review:** the target can change by up to 100 kcal, at most once every 14 days. A safety limit can make the change larger, and the app then says so. It needs at least 4 weigh-ins in each of the last two weeks.
- **Telegram, if you want it:** a morning exercise message, a night food reminder and the weekly report. The code is ready, but it needs a bot and the live site.

There is also a read-only sample account with made-up data.

## Screenshots

These pictures are from a test with made-up data.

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

## How the AI part works

The AI only names the foods and guesses the grams. It never gives the calories.

1. The phone makes the photo smaller. The server makes a new, smaller copy and removes hidden data, such as the place.
2. Google Gemini returns a list. Each food has a name, up to 3 other possible names, and low, likely and high grams.
3. Our code looks for each name in our own food table of 692 foods. It tries exact names first, then similar words and similar meaning. It never makes up a new food.
4. Our code calculates calories, protein, carbs and fat as a range. The range is wider for photos and for our own recipes.
5. You check the list. A food marked "Not sure, please check" must be confirmed or changed before you can save.

A food is marked when the match is weak, when it could be another food with quite different calories, or when it is a mixed dish read from a photo. The app does not use the AI's own confidence. In an early test, the AI was sure about a wrong answer.

If the AI is busy or the daily limit is reached, you can still search by hand. The limit is 10 reads a day for each person and 240 for the whole app.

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
- **Photos of Filipino dishes are often named wrong.** The main dish was wrong in 10 of 25.
- **The ranges are very wide.** A 400 kcal meal is usually shown as about 200 to 700. This is partly why the true value is often inside.
- **Our way was not more accurate than asking the AI for calories directly.** That gave a 27% error, and ours gave 28%. What our way adds is a source for each number and a range.
- **Most photo foods are marked "please check"**, so the mark does not say much yet.
- The weighed meals are cafeteria food from the United States, photographed from above by a fixed camera.
- The samples are small. The typed meals were written by us and were also used to fix problems, so new meals may do worse.
- The photo tests were not repeated after the latest changes to the AI instructions.

The method, error margins and all results are in [evals/README.md](evals/README.md).

## Safety rules

The targets come from fixed formulas in tested code, not from AI. The rules and their sources are in [docs/health-rules.md](docs/health-rules.md).

- Only for adults 18 and older.
- No target during pregnancy or breastfeeding.
- With a current or past eating disorder, the app does not show calories, food or weight. Only the exercise plan can stay.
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
- Passwords and recovery codes are stored only as hashes.
- You can download your data or delete your account in Settings.
- The person who runs Evexia can see what is in the database. The app says this in its terms.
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
- **Server:** Python 3.13, FastAPI, SQLAlchemy and Alembic.
- **Database:** Postgres. pgvector helps find foods with a similar meaning.
- **Timed jobs:** morning, night and weekly. They do nothing until a live database is set up.
- **Planned hosting:** free plans on Vercel, Render and Neon. The steps are in [docs/going-live.md](docs/going-live.md).

```
frontend/   Screens and drawings
mobile/     Android app that packs the same screens
backend/    API, health rules, exercise planner, timed jobs and food data
evals/      Accuracy tests
docs/       Health rules, design and steps for going live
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
```

- **Server tests** cover the health rules, food matching, ranges, exercise plans, accounts, timed jobs, and that one user cannot open another user's data.
- **Browser tests** go through sign up, a meal and a workout, for both gain and lose. They use a fake food reader, so they do not call Google.
- **GitHub Actions** is set to run the server tests, screen tests, code checks and web build on each pull request and each push to `main`. When the matching files change, it is also set to run the browser tests and a test build of the Android app. Those two are new and have not run on GitHub yet.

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
- The app text is in simple English only.
- Free hosting can be slow to wake up after a quiet time.
- Google's free plan does not allow users in the EU, the UK or Switzerland, so invites are not for people there.

## Data and licences

| What | Source | Licence |
|---|---|---|
| 520 foods | [USDA FoodData Central](https://fdc.nal.usda.gov/) (SR Legacy and FNDDS) | Public domain |
| 172 recipes, mostly Filipino dishes | Written for this app, using USDA ingredients | Part of this project |
| Exercises | [free-exercise-db](https://github.com/yuhonas/free-exercise-db), text rewritten, no pictures used | Public domain (Unlicense) |
| Weighed meals for testing | [Nutrition5k](https://github.com/google-research-datasets/Nutrition5k), Google Research | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Filipino food photos for testing | Wikimedia Commons | Different for each photo, listed in `evals/data/filipino.json` |
| Cabin font | [The Cabin Project Authors](https://github.com/impallari/Cabin) | SIL Open Font License 1.1 |

The test photos are not stored in this repo. Nutrition5k is from Thames et al., "Nutrition5k: Towards Automatic Nutritional Understanding of Generic Food", CVPR 2021.

Evexia is an independent hobby project. It is not connected to or approved by any of these sources.
