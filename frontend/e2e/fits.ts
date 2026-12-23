import type { Page } from '@playwright/test'

/** Words that are cut, days that lie on each other, or a page that scrolls sideways. */
export const cutOff = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = []
    const over = document.documentElement.scrollWidth - document.documentElement.clientWidth
    if (over > 0) found.push(`page is ${over} px too wide`)
    const visible = (el: Element) => el.checkVisibility() && !el.closest('.visually-hidden, .art-day-comma, [aria-hidden="true"]')
    for (const el of document.querySelectorAll('h1, h2, h3, p, b, li, dt, dd, label, legend, button, a, .art-choice-text > span, .art-day-name, .art-navtile')) {
      if (!visible(el)) continue
      const box = document.createRange()
      box.selectNodeContents(el)
      const r = box.getBoundingClientRect()
      if (r.width && (r.right > innerWidth + 1 || r.left < -1)) found.push(`cut: ${el.textContent!.slice(0, 40)}`)
    }
    const days = [...document.querySelectorAll('.art-days li')].map((li) => {
      const box = document.createRange()
      box.selectNodeContents(li.querySelector('.art-day-name')!)
      return box.getBoundingClientRect()
    })
    days.forEach((r, i) => {
      const next = days[i + 1]
      if (next && r.right > next.left && Math.abs(r.top - next.top) < 5) found.push(`day ${i} lies on the next one`)
    })
    return found
  })

/** Buttons, links and choices that cannot be pressed after scrolling to them: off the screen, or under something. */
export const blocked = (page: Page) =>
  page.evaluate(() => {
    const found = new Set<string>()
    for (const el of document.querySelectorAll('.page button, .page a, .page label')) {
      if (!el.checkVisibility() || el.closest('.visually-hidden')) continue
      el.scrollIntoView({ block: 'center', behavior: 'instant' })
      const r = el.getClientRects()[0]
      const name = (el.getAttribute('aria-label') ?? el.textContent)!.slice(0, 40)
      if (r.left < 0 || r.right > innerWidth + 1) found.add(`outside: ${name}`)
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      if (!top || !el.contains(top)) found.add(`${name} is under ${top?.className || top?.tagName}`)
    }
    scrollTo(0, 0)
    return [...found]
  })
