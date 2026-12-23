// Makes the browser and phone icons from the logo in src/art/logo.
// Run after changing the logo: node scripts/icons.mjs (needs Chrome).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const root = new URL('..', import.meta.url)
const inside = (name) => readFileSync(new URL(`src/art/logo/${name}.svg`, root), 'utf8').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
const CLAY = '#D2703A'
/** The mark in the middle of a clay square. share is how much of the square it may use. */
const tile = (name, share, corner = 0) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" rx="${corner}" fill="${CLAY}"/><g transform="translate(100,100) scale(${share}) translate(-100,-100)">${inside(name)}</g></svg>`

mkdirSync(new URL('public/', root), { recursive: true })
writeFileSync(new URL('public/favicon.svg', root), tile('logo-small', 0.92, 26))

// A maskable icon may be cut to a circle of 80%, so its mark is smaller and the ground fills the square.
const icons = [['icon-192.png', 192, 0.82], ['icon-512.png', 512, 0.82], ['icon-maskable-512.png', 512, 0.62], ['apple-touch-icon.png', 180, 0.8]]
const browser = await chromium.launch({ channel: 'chrome' })
for (const [name, size, share] of icons) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${tile('logo', share)}`)
  await page.screenshot({ path: fileURLToPath(new URL(`public/${name}`, root)) })
}
await browser.close()
console.log('Icons made from the long jumper')
