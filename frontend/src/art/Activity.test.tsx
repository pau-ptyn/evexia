import { render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { CheckFrame, NoSensor, PushUpFigure, SquatFigure, StepThread } from './Activity'

/** Width of all sewn rows together, in footprints. */
const prints = (steps: number) => {
  const { container, unmount } = render(<StepThread steps={steps} />)
  const sum = [...container.querySelectorAll('rect')].reduce((all, r) => all + Number(r.getAttribute('width')), 0)
  unmount()
  return sum / 15.5
}

describe('StepThread', () => {
  test('gets one footprint for every 250 steps, and one for the first step', () => {
    expect([0, 1, 12, 250, 800, 5000, 25000].map(prints)).toEqual([0, 1, 1, 1, 4, 20, 100])
  })

  test('draws nothing for a number that cannot be right, and stays small for a huge one', () => {
    expect([Number.NaN, -5].map(prints)).toEqual([0, 0])
    expect(prints(100_000)).toBe(160)
  })

  test('has no text and is hidden from screen readers', () => {
    const { container } = render(<StepThread steps={9000} />)
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
    expect(container).toHaveTextContent('')
  })
})

test('CheckFrame shows its children and hides only the border from screen readers', () => {
  const { container } = render(<CheckFrame><button>Stop</button></CheckFrame>)
  expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
  expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
})

test('figures take a label, and are hidden without one', () => {
  const { container } = render(<><SquatFigure label="Squat" /><PushUpFigure /></>)
  expect(screen.getByRole('img', { name: 'Squat' })).toBeInTheDocument()
  expect(container.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1)
})

test('drawings are small, have no broken numbers, and every used id exists once', () => {
  const html = renderToStaticMarkup(<><StepThread steps={25000} /><StepThread steps={0} /><CheckFrame>x</CheckFrame><CheckFrame>x</CheckFrame><NoSensor /></>)
  expect(html).not.toMatch(/NaN|undefined|Infinity/)
  expect(html.length).toBeLessThan(60_000)
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])
  expect(new Set(ids).size).toBe(ids.length)
  for (const [, used] of html.matchAll(/(?:url\(|href=")#([^)"]+)/g)) expect(ids).toContain(used)
})
