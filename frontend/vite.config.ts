import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

const api = process.env.API_URL ?? 'http://127.0.0.1:8000'
const { version } = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8')) as { version: string }
const port = Number(process.env.WEB_PORT ?? 5173)

/** Google's licence texts go out with the body tracking files (see public/pose/THIRD_PARTY.md). */
const licences: Plugin = {
  name: 'licences',
  apply: 'build',
  generateBundle() {
    for (const name of ['LICENSE', 'NOTICE'])
      this.emitFile({ type: 'asset', fileName: `pose/${name}.txt`, source: readFileSync(new URL(`node_modules/@mediapipe/tasks-vision/${name}`, import.meta.url)) })
    this.emitFile({ type: 'asset', fileName: 'fonts/Cabin-LICENSE.txt', source: readFileSync(new URL('node_modules/@fontsource-variable/cabin/LICENSE', import.meta.url)) })
  },
}

export default defineConfig({
  plugins: [react(), licences],
  define: { __APP_VERSION__: JSON.stringify(version) }, // the Android app reads the same number, see mobile/android/app/build.gradle
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@mediapipe/tasks-vision'] }, // already one file; else the dev page reloads when the camera opens
  server: { port, strictPort: true, proxy: { '/api': api } },
  preview: { port, strictPort: true, proxy: { '/api': api } },
  // Long sign-up tests need more than the usual 5 seconds on a busy computer.
  test: { environment: 'jsdom', testTimeout: 20_000, setupFiles: './src/test/setup.ts', include: ['src/**/*.test.{ts,tsx}'] },
})
