# Going live

Not done yet. Everything here uses free plans. Checked against the official pages on December 23, 2026.

| Site | What it runs | Free plan | Card |
|---|---|---|---|
| Google AI Studio | Reads food photos | Google may use the photos and text to improve its products | Keep billing off |
| Neon | Database | 1 GB for each project, sleeps after 5 quiet minutes | Not needed |
| Render | API | 750 hours a month, sleeps after 15 quiet minutes, then needs about a minute to start | Render says not needed. Some people were still asked for one to prove who they are |
| Vercel | Website | 100 GB a month | We found no request for a card on its Hobby plan page |

**Stop if a site asks for a card.** Nothing is lost, and you can decide later.

Keep a private note, such as in a password manager, for the secret values you collect. Never put them in a file of this project, in a chat or in a picture.

## Before you start

- The newest code must be on GitHub, on the `main` branch, and the Tests check must be green.
- The app must already run on your computer. The steps are in the [README](../README.md).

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
.venv\Scripts\Activate.ps1
$env:APP_ENV = 'live'
$env:DATABASE_URL = 'paste the Neon address here'
alembic upgrade head
python -m app.foods.seed
python -m app.exercise.seed
python -m app.demo
```

The foods command should say `692 foods are in the table`. The last command should say `Sample account is up to date.`

**This window now works on the real database.** Keep it open for steps 6 and 8, and close it after that. Do not run tests in it.

## 4. API on Render

1. Sign up at https://render.com with your GitHub account.
2. Choose **New > Blueprint** and connect this repo. Render reads `render.yaml`.
3. Render asks for the secret values:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the Neon address from step 2 |
   | `GEMINI_API_KEY` | the new key from step 1 |
   | `WEB_ORIGIN` | `https://example.invalid` for now. You change it in step 5 |
   | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_NAME`, `TELEGRAM_WEBHOOK_SECRET` | the values from step 6. Do step 6, part 1 first, or leave them empty and add them later |

4. Click **Deploy Blueprint** and wait until the service is live.
5. Copy its address from the top of the service page. Open that address with `/api/health` at the end. You should see `{"ok":true}`.

Render asks for these values only the first time. Later, change them in the service under **Environment**.

## 5. Website on Vercel

1. Look at the Render address. If it is not exactly `https://evexia-api.onrender.com`, change it in `frontend/vercel.json`, then commit and push. **Do not skip this.** With a wrong address, passwords could go to someone else's server.
2. Sign up at https://vercel.com with the same GitHub account and choose the free **Hobby** plan. It is for personal projects.
3. Make a new **Project** and **Import** this repo.
4. Next to **Root Directory**, click **Edit** and choose `frontend`. Then click **Deploy**.
5. Copy the main address of the project, such as `https://evexia.vercel.app`. Do not use the long address of a single deployment.
6. In Render, open **Environment** and set `WEB_ORIGIN` to that address, with `https://` and no `/` at the end. Save and wait for the new deploy.

Until `WEB_ORIGIN` is right, the pages open but sign up and login say "Please use the Evexia page to do this."

On the free plan, Vercel only publishes commits made by the owner of the Vercel account.

## 6. Telegram (you can skip this)

**Part 1. Make the bot.**

1. In Telegram, open **@BotFather**, send `/newbot` and follow the questions. It gives you a token.
2. Make a webhook secret in any PowerShell window with the `.venv` active:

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

## Check on the real site

- Reload `/settings`, and open a password reset link.
- Sign up, log in and log out. This proves that cookies and the origin check work through Vercel.
- Take a photo with a real phone, also a HEIC photo from an iPhone, and one of nearly 8 MB.
- Open the site after 15 quiet minutes, while Render is asleep.
- Link Telegram in Settings and get a message. Run the same job again: no second message may come.

## Later

- **New code:** push to `main`. Vercel publishes at once. Render waits until every GitHub check is green, so a failed check, or no GitHub minutes left, also stops the API update.
- **GitHub minutes:** a private repo on the free plan gets $12 of run time a month, about 2,000 minutes. With no payment method, jobs stop when it is used up, and so do the Telegram messages. See the use under **Settings > Billing** of your GitHub account.
- **Render** includes 500 build minutes and 5 GB of traffic a month. With no card, it stops the service or new builds when these are used up. It does not send a bill.
- **If the repo becomes public,** GitHub stops the timed jobs after 60 days without activity. Turn them on again under **Actions**.
