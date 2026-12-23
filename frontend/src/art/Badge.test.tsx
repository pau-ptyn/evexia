import { render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { BadgeDrawing, RewardCloth, type BadgeId } from './index'
import { T } from './palette'

const IDS: BadgeId[] = ['first_check', 'squats_100', 'push_ups_100', 'plank_60', 'steps_5000', 'steps_100000', 'active_10', 'points_500']
const html = (id: string, earned: boolean, size = 72) => renderToStaticMarkup(<BadgeDrawing id={id} earned={earned} size={size} />)

describe('BadgeDrawing', () => {
  test('every badge has its own picture, and looks different before it is earned', () => {
    expect(new Set(IDS.flatMap((id) => [html(id, true), html(id, false)])).size).toBe(16)
  })

  test('every badge has its own edge', () => {
    const edges = IDS.map((id) => {
      const { container, unmount } = render(<BadgeDrawing id={id} earned={false} />)
      const d = container.querySelector('path[fill="#F3EBD8"]')?.getAttribute('d')
      unmount()
      return d
    })
    expect(edges).not.toContain(undefined)
    expect(new Set(edges).size).toBe(8)
  })

  test('is only decoration, in the asked size', () => {
    const { container } = render(<BadgeDrawing id="plank_60" earned size={120} />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).toHaveAttribute('width', '120')
    expect(container).toHaveTextContent('')
  })

  test.each(['new_badge', '', 'toString', '__proto__'])('an unknown id (%s) gets a plain patch', (id) => {
    expect(html(id, true)).toBe(html('something_else', true))
    expect(html(id, true)).toContain('<path')
  })

  test('has no broken numbers and stays light enough for a phone', () => {
    for (const size of [72, 120]) {
      for (const earned of [true, false]) {
        const all = IDS.map((id) => html(id, earned, size)).join('')
        expect(all).not.toMatch(/NaN|undefined|Infinity/)
        expect(all.length).toBeLessThan(earned ? 260_000 : 80_000)
      }
    }
  })
})

test('RewardCloth has one flower for every 50 pesos, and an unknown amount does not crash', () => {
  const cloth = (pesos: number) => renderToStaticMarkup(<RewardCloth pesos={pesos} />)
  // The golden middle of a flower is one cross with two legs.
  const flowers = (pesos: number) => cloth(pesos).split(`stroke="${T.gold[1]}"`).length - 1
  expect([50, 100, 200, 75].map((n) => flowers(n))).toEqual([1, 2, 4, 1])
  expect(cloth(200)).toContain('aria-hidden="true"')
  expect(cloth(Number.NaN)).not.toMatch(/NaN|undefined/)
})
