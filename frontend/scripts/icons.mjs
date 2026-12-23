// Makes the browser and phone icons from the logo chosen in src/lib/brand.ts.
// Run after changing the logo: node scripts/icons.mjs (needs Chrome).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const root = new URL('..', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')
const variant = read('src/lib/brand.ts').match(/LOGO: LogoVariant = '([abc])'/)[1]
const svg = read(`src/art/logo/logo-${variant}.svg`)
mkdirSync(new URL('public/', root), { recursive: true })
writeFileSync(new URL('public/favicon.svg', root), svg)

// On the sea-blue icon the blue strokes become light, as in <Logo icon="square">.
const light = svg.replaceAll(/#1C5474/gi, '#F2F7F4')
const browser = await chromium.launch({ channel: 'chrome' })
const icons = [['icon-192.png', 192, 0.7], ['icon-512.png', 512, 0.7], ['icon-maskable-512.png', 512, 0.58], ['apple-touch-icon.png', 180, 0.7]]
for (const [name, size, share] of icons) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>body{margin:0;height:100vh;display:grid;place-items:center;background:#1C5474}svg{width:${share * 100}vw;height:${share * 100}vh}</style>${light}`)
  await page.screenshot({ path: new URL(`public/${name}`, root).pathname.replace(/^\/([A-Z]:)/i, '$1') })
}
await browser.close()
console.log(`Icons made from logo ${variant}`)
