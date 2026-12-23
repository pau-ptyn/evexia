# Going live

Not done yet. Everything here uses free plans. Stop if a site asks for a card.

1. **Gemini:** make a new API key and delete the old one. Keep billing off.
2. **Neon:** make a Postgres project in Singapore. Copy the direct connection address, not the pooled one.
3. **Fill the database.** Run these from `backend`, with `DATABASE_URL`, `GEMINI_API_KEY` and `APP_ENV=live` set only for that terminal:
   ```
   alembic upgrade head
   python -m app.foods.seed
   python -m app.exercise.seed
   python -m app.demo
   ```
4. **Render:** make a Blueprint from `render.yaml` and type the secret values there. `WEB_ORIGIN` is the exact Vercel address, with `https://` and no `/` at the end.
5. **Vercel:** import the repo with `frontend` as the root directory. If Render did not give the address `evexia-api.onrender.com`, change it in `frontend/vercel.json`.
6. **Telegram:** make a bot with BotFather. Put its token, its name and a long random webhook secret in Render, then run `python -m app.telegram.setup`.
7. **GitHub:** add the Actions secrets `DATABASE_URL` and `TELEGRAM_BOT_TOKEN`. Start each job once by hand and check that its log shows no personal data.
8. **Invites:** `python -m app.auth.cli invite` makes one sign up code.

## Check on the real site

- Reload `/settings`, and open a password reset link.
- Sign up, log in and log out. This proves that cookies and the origin check work through Vercel.
- Take a photo with a real phone, also a HEIC photo from an iPhone, and one of nearly 8 MB.
- Open the site after 15 quiet minutes, while Render is asleep.
- Get a Telegram message, and run the job again: no second message may come.

GitHub stops scheduled jobs in a public repo after 60 days without activity. Turn them on again under Actions.
