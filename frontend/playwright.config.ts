import { defineConfig, devices } from '@playwright/test'

const WEB = 'http://localhost:5180'
const API = 'http://127.0.0.1:8010'

/** `npm run e2e` starts the real API (with its own empty database and a fake food reader) and the web app. */
export default defineConfig({
  testDir: './e2e',
  timeout: 180_000, // the long tests walk through many screens, and a busy computer needs over a minute for that
  workers: 1,
  reporter: 'list',
  use: { ...devices['Pixel 7'], channel: 'chrome', viewport: { width: 390, height: 844 }, baseURL: WEB, timezoneId: 'Asia/Manila', trace: 'retain-on-failure' },
  webServer: [
    { command: `${process.platform === 'win32' ? '"../backend/.venv/Scripts/python"' : '../backend/.venv/bin/python'} e2e/backend.py serve`, url: `${API}/api/health`, timeout: 120_000, reuseExistingServer: true, env: { WEB_ORIGIN: WEB } },
    // The built app, with its own folder and port, so it can run next to another Vite of this project.
    { command: 'npx vite build --outDir node_modules/.e2e && npx vite preview --bypass-lock --outDir node_modules/.e2e', url: WEB, reuseExistingServer: true, env: { API_URL: API, WEB_PORT: '5180' } },
  ],
})
