# Going live

Not done yet. Everything here uses free plans. Checked against the official pages on December 23, 2026.

| Site | What it runs | Free plan | Card |
|---|---|---|---|
| Google AI Studio | Reads food photos | Google may use the photos and text to improve its products | Keep billing off |
| Neon | Database | For each project: 1 GB of data, 100 compute hours (CU-hours) and 5 GB of traffic a month. Sleeps after 5 quiet minutes | Neon says not needed |
| Render | API | 750 hours, 5 GB of traffic and 500 build minutes a month. Sleeps after 15 quiet minutes, then needs about a minute to start | Its pages do not clearly say. Some people were asked for one to prove who they are |
| Vercel | Website | 100 GB to visitors and 1 million requests a month | We found no request for a card on its Hobby plan page |
| GitHub | Code, checks and timed jobs | $12 of run time a month for a private repo | Not needed. Without one, jobs stop when it is used up |
| Telegram | Messages (you can skip it) | Bots are free | Not needed |
| Resend | Email about reward requests (you can skip it) | 3,000 emails a month, 100 a day | Resend says not needed |

**Stop if a site asks for a card.** Nothing is lost, and you can decide later.

Keep a private note, such as in a password manager, for the secret values you collect. Never put them in a file of this project, in a chat or in a picture.

## Before you start

- **The login limit fix must be on GitHub too.** See [Must be built first](#must-be-built-first). Do not go live without it.
- The newest code must be on GitHub, on the `main` branch. This includes the two new files in `backend/alembic/versions` and the folder `frontend/public/pose`.
- **Every** check on that commit must be green, not only Tests: also Browser tests and Android when they ran. Render does not update the API after a red check. On December 23, 2026, Browser tests was red on `main`. The fix for it was not on GitHub yet.
- The app must already run on your computer. The steps are in the [README](../README.md).
- Try the app on your phone by cable first: [phone-test.md](phone-test.md), way A.

## Must be built first

Both parts are built in the code. Nothing has been tested on the real sites yet, because that needs Vercel and Render. The steps that ask for `PROXY_SECRET` below turn on the first part.

### 1. Login limits for website visitors (needed)

**The problem.** The website sends every API call through Vercel. Render then sees Vercel's address, not the visitor's. Without the fix, all website visitors share the login, recovery and sample account limits:

- 5 wrong passwords for one email, made by a stranger, also lock the owner of that email out for 15 minutes.
- 100 wrong tries, by anybody, lock login for the whole website for 15 minutes.
- Only 30 people in 15 minutes can open the sample account.

The Android app calls Render directly, so it does not have this problem.

**How it works.** Vercel adds a secret header, `X-Evexia-Proxy`, to each API call. When the secret is right, the API believes the visitor address that Vercel sends. Vercel describes this way in [Restricting your origin to Vercel traffic](https://vercel.com/docs/routing/rewrites#restricting-your-origin-to-vercel-traffic).

- `frontend/vercel.json` sends `/api` to Render and adds the header. `$PROXY_SECRET` there is only a name. The real value never goes into the file.
- `caller_address` in `backend/app/auth/router.py` compares the secret. If it is right, it uses the first address in `X-Forwarded-For`. In every other case it uses `CF-Connecting-IP`, as for the Android app. No call is refused.
- The secret and the address are never written to a log.
- The tests are in `backend/tests/auth/test_limits.py`.

If the secret is missing or wrong on one side, the site still works, but visitors share the limits again. So the test in [Check on the real site](#check-on-the-real-site) is needed.

Keep the headers for `/api` inside its entry under `routes`. In Vercel's code, `routes` come before `headers`, so the list under `headers` may not reach `/api`.

### 2. Files for the camera check (recommended)

The exercise check loads these files from our own website, only after the person presses Start:

| File | Size |
|---|---|
| `/assets/vision_wasm_module_internal-….wasm` | 13.8 MB, about 3.8 MB when compressed |
| `/pose/pose_landmarker_lite.v1.task` | 5.8 MB |
| Two scripts in `/assets` | 0.5 MB, about 0.1 MB when compressed |

Vercel compresses wasm. The `.task` type is not on its list, so count on about 10 MB for the first check of each visitor. The 100 GB is then enough for about 10,000 first checks a month. The Android app has the files inside and downloads nothing.

`frontend/vercel.json` now has:

- **Caching.** Browsers keep `/assets` for a year, because each new version has a new file name. They keep `/pose` for one day and then ask again, so a wrong answer cannot stay for long. Still give a new model a new file name, such as `v2`.
- **Missing files.** A missing file in `/assets` or `/pose` gives an error, not the web page.
- **API answers.** Vercel and the browser are told not to keep them.
- **Security headers.** Other sites cannot show Evexia in a frame. Only our own page may use the camera. The microphone and location are off.

**Not built: a full content security policy.** The small one we have does not limit scripts, workers or wasm. If you want a full one, start with this and test every screen:

```
default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src 'self' blob: data:; font-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
```

Without `'wasm-unsafe-eval'`, the camera check cannot start. `connect-src 'self'` also blocks the usage numbers that MediaPipe tries to send to Google.

## 1. Gemini key

1. Open https://aistudio.google.com/apikey and make a new key.
2. Delete the old key there. Put the new one in your local `.env` too.
3. Do not turn on billing.

## 2. Database on Neon

1. Sign up at https://neon.com and make a project. Choose the region **AWS Asia Pacific (Singapore)**.
2. Click **Connect**. Turn **Connection pooling** off.
3. Copy the address. It starts with `postgresql://`. It must not contain `-pooler`.

## 3. Fill the database

Open a new PowerShell window in the main folder. Keep the single quotes, because the address contains special signs.

```powershell
cd backend
Set-ExecutionPolicy -Scope Process Bypass -Force
.venv\Scripts\Activate.ps1
$env:APP_ENV = 'live'
$env:DATABASE_URL = 'paste the Neon address here'
alembic upgrade head
alembic current
python -m app.foods.seed
python -m app.exercise.seed
python -m app.demo
```

The second line lets this one window run the `.venv` script. Windows blocks it otherwise.

`alembic upgrade head` makes all tables, also the new ones for steps and exercise checks. It may print nothing. `alembic current` should then show `e81b6f0c4a27 (head)`. With newer code the letters can differ, but `(head)` must be there.

The foods command should say `693 foods are in the table`. The last command should say `Sample account is up to date.`

**This window now works on the real database.** Keep it open for steps 4, 6 and 8, and close it after that. Do not run tests in it.

## 4. API on Render

1. Make a secret for Vercel and Render, in the window from step 3. Keep it in your private note:

   ```powershell
   python -c "import secrets; print(secrets.token_urlsafe(32))"
   ```

2. Sign up at https://render.com with your GitHub account.
3. Choose **New > Blueprint** and connect this repo. Render reads `render.yaml`.
4. Render asks for the secret values:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the Neon address from step 2 |
   | `GEMINI_API_KEY` | the new key from step 1 |
   | `WEB_ORIGIN` | `https://example.invalid` for now. You change it in step 5 |
   | `PROXY_SECRET` | the secret from part 1 |
   | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_NAME`, `TELEGRAM_WEBHOOK_SECRET` | the values from step 6. Do step 6, part 1 first, or leave them empty and add them later |
   | `OWNER_EMAIL`, `RESEND_API_KEY` | the values from step 10, or leave them empty and add them later |

5. Click **Deploy Blueprint** and wait until the service is live.
6. Copy its address from the top of the service page. Open that address with `/api/health` at the end. You should see `{"ok":true}`.

Render asks for these values only the first time. Later, change them in the service under **Environment**.

Render runs `alembic upgrade head` at each start, so later database changes happen by themselves.

## 5. Website on Vercel

1. Look at the Render address. If it is not exactly `https://evexia-api.onrender.com`, change it in `frontend/vercel.json`, then commit and push. **Do not skip this.** With a wrong address, passwords could go to someone else's server.
2. Sign up at https://vercel.com with the same GitHub account and choose the free **Hobby** plan. It is for personal projects.
3. Make a new **Project** and **Import** this repo.
4. Next to **Root Directory**, click **Edit** and choose `frontend`.
5. Under **Environment Variables**, add `PROXY_SECRET` with the same secret as in Render. Choose the type **Secret** and only **Production**. Then click **Deploy**. If you change it later, deploy again, because old deployments keep the old value.
6. Copy the main address of the project, such as `https://evexia.vercel.app`. Do not use the long address of a single deployment.
7. In Render, open **Environment** and set `WEB_ORIGIN` to that address, with `https://` and no `/` at the end. Save and wait for the new deploy.

Until `WEB_ORIGIN` is right, the pages open but sign up and login say "Please use the Evexia page to do this."

On the free plan, Vercel only publishes commits made by the owner of the Vercel account.

## 6. Telegram (you can skip this)

**Part 1. Make the bot.**

1. In Telegram, open **@BotFather**, send `/newbot` and follow the questions. It gives you a token.
2. Make a webhook secret in the window from step 3. Do not use the one from step 4 again:

   ```powershell
   python -c "import secrets; print(secrets.token_urlsafe(32))"
   ```

3. Put three values in Render under **Environment**: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_NAME` (the name that ends in `bot`, without `@`) and `TELEGRAM_WEBHOOK_SECRET`. Save and wait for the deploy.

**Part 2. Tell Telegram where the API is.** Do this after step 4. Use the window from step 3 and **the Render address, not the Vercel one**:

```powershell
$env:TELEGRAM_BOT_TOKEN = 'paste the token'
$env:TELEGRAM_WEBHOOK_SECRET = 'paste the same secret as in Render'
python -m app.telegram.setup https://evexia-api.onrender.com
```

It should say `Telegram webhook is set.` Do it again if the address, the token or the secret changes.

## 7. Timed jobs on GitHub

1. In the GitHub repo, open **Settings > Secrets and variables > Actions**.
2. Click **New repository secret** and add `DATABASE_URL`. Add `TELEGRAM_BOT_TOKEN` too if you did step 6.
3. Open **Actions > Jobs > Run workflow**. Run `morning`, `night` and `weekly` once each.
4. Open each log. It must be green and show only counts, with no email, name or key.

Run them before you invite people, so a test does not send them a message.

## 8. Invites

In the window from step 3:

```powershell
python -m app.auth.cli invite
```

Each run prints one code for one new account. Do not invite people in the EU, the UK or Switzerland.

If someone loses both the password and the recovery code, make a link that works for 30 minutes:

```powershell
$env:WEB_ORIGIN = 'https://your-address.vercel.app'
python -m app.auth.cli reset-link their@email
```

## 9. Android app

The app talks to **Render directly, not to Vercel**. The address is put inside the app when it is built, so a new address needs a new app. The app does not use `WEB_ORIGIN`.

- **To try it yourself, with no key:** see [phone-test.md](phone-test.md), way B.
- **To give it to others:** only you make the signing key. Follow **Make a release** in [mobile/README.md](../mobile/README.md), and use the Render address:

  ```powershell
  powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1 -ApiUrl https://evexia-api.onrender.com
  ```

  Run it in the `mobile` folder. The file is `dist\Evexia-<version>.apk`. A release is packed in a different way from a test version, so test steps, camera and food photo again with it.

Do not sign up for Google Play. It asks for a payment. You can give people the APK file yourself.

When the terms change (`TERMS` in the code), also make a new app. An old app cannot make new accounts after that.

## 10. Rewards and email (you can skip this)

People can ask for ₱50, ₱100 or ₱200 for their points. You check each request and pay by hand. Evexia sends no money.

**To turn on requests:** make your own Evexia account first, because nobody can sign up with the owner email later. Then, in Render, open **Environment** and set `OWNER_EMAIL` to the email of your own Evexia account. Only that account sees **Settings > Reward requests**. While it is empty, nobody can ask.

**To also get an email for each request** (checked on December 24, 2026):

1. Sign up at https://resend.com **with the same email as `OWNER_EMAIL`**. Without your own domain, Resend only sends to the email of your Resend account.
2. Make an API key there. If you can choose, let it only send email.
3. Put it in Render as `RESEND_API_KEY`. Save and wait for the deploy.

You do not need a domain. The email comes from `onboarding@resend.dev`, so look in the spam folder too.

The email shows who asked, the amount, the points and the days. It passes through Resend, which keeps it for 30 days on the free plan. It never has the QR code. If an email does not come, the request is still in **Settings > Reward requests**.

## Check on the real site

- **Login limits.** Use an email with no account, such as `test@example.com`. On your computer's Wi-Fi, enter a wrong password 6 times. The last try must say "Too many tries". Then try the same email on the website with a phone on **mobile data**. It must say "The email or password is wrong." If it says "Too many tries", the secret does not work yet. Do not invite people.
- **Files and headers.** Use your own website address:

  ```powershell
  curl.exe -sI https://your-address.vercel.app/pose/pose_landmarker_lite.v1.task
  curl.exe -sI https://your-address.vercel.app/pose/missing.task
  curl.exe -sI https://your-address.vercel.app/assets/missing.js
  curl.exe -s -D - https://your-address.vercel.app/api/health
  ```

  The first must say 200 and `max-age=86400`. The two missing files must say 404. If `missing.js` also shows `max-age=31536000`, a browser can remember that error for a long time. The last must show `{"ok":true}` and `no-store`. Run it twice: `x-vercel-cache` must never say `HIT`.
- Search for a food on the website. This proves that the part of the address after `?` reaches the API.
- Do an exercise check on the website with a phone. If it does not load, look for the `.wasm` and `.task` files in the browser's network list. Both must answer 200, and neither may be a web page.
- Reload `/settings`, and open a password reset link.
- Sign up, log in and log out. This proves that cookies and the origin check work through Vercel.
- Take a photo with a real phone, also a HEIC photo from an iPhone, and one of nearly 8 MB.
- Open the site after 15 quiet minutes, while Render is asleep.
- Link Telegram in Settings and get a message. Run the same job again: no second message may come.

## Later

- **New code:** push to `main`. Vercel publishes at once. Render waits until every GitHub check is green, so a failed check, or no GitHub minutes left, also stops the API update. The new pages can then be live with the old API, so look at both after each push.
- **Database changes:** never run `alembic downgrade` on the real database. It can delete people's data, such as all saved planks.
- **GitHub minutes:** a private repo on the free plan gets $12 of run time a month, about 2,000 minutes. With no payment method, jobs stop when it is used up, and so do the Telegram messages. See the use under **Settings > Billing** of your GitHub account.
- **Render:** with no card, it stops the service or new builds when the free amount is used up. It does not send a bill.
- **Neon:** when the compute hours or traffic are used up, the database stops until the next month. When the 1 GB is full, nothing new can be saved. The data is not deleted.
- **Vercel:** when the free amount is used up, you may have to wait up to 30 days.
- **If the repo becomes public,** GitHub stops the timed jobs after 60 days without activity. Turn them on again under **Actions**.
- **Timed jobs can be late,** and GitHub can skip one when it is very busy. The weekly job has a second run two hours later, which only does what the first one missed. For a missed morning or night message there is no second run. You can start any job again under **Actions > Jobs > Run workflow**; nobody gets the same message twice.
