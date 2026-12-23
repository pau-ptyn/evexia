import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  DayMark, Figure, FOOD_KINDS, FoodDrawing, Frieze, LeafMeter, LoadingScreen, Logo, PaintButton, PaintChoice, PaintField, PlateDrawing, POSES, Sea,
  WaveMeter, type FriezeDay,
} from './index'
import { friezeLayout, whenOf } from './friezeLayout'
import { poseShape } from './poses'
import { aroundScale, fillShare } from './meterMaths'
import logo from './logo/logo.svg?raw'
import logoSmall from './logo/logo-small.svg?raw'

const week: FriezeDay[] = [
  { label: 'Mon', pose: 'squat', state: 'done' },
  { label: 'Tue', pose: 'pull', state: 'missed' },
  { label: 'Wed', pose: 'push', state: 'today' },
  { label: 'Thu', pose: 'rest', state: 'rest' },
  { label: 'Fri', pose: 'lunge', state: 'upcoming', note: 'Legs' },
  { label: 'Sat', pose: 'walk', state: 'expected' },
  { label: 'Sun', pose: 'rest', state: 'rest' },
]
const weekDone = week.map((d, i): FriezeDay => (i === 2 ? { ...d, state: 'done', isToday: true } : d))

afterEach(() => vi.unstubAllGlobals())

describe('drawings', () => {
  test('look the same on every render', () => {
    const page = (
      <>
        <Frieze days={week} variant="week" />
        <PlateDrawing />
        {POSES.map((pose) => <Figure key={pose} pose={pose} mode="half" />)}
      </>
    )
    expect(renderToStaticMarkup(page)).toBe(renderToStaticMarkup(page))
  })

  test('have no broken numbers in any pose, mode, food or width', () => {
    const html = renderToStaticMarkup(
      <>
        {POSES.flatMap((pose) => (['painted', 'half', 'faded', 'outline'] as const).map((mode) => <Figure key={pose + mode} pose={pose} mode={mode} narrow />))}
        {FOOD_KINDS.map((kind) => <FoodDrawing key={kind} kind={kind} />)}
      </>,
    )
    expect(html).not.toMatch(/NaN|undefined|Infinity/)
    // JSON turns NaN into null
    for (const width of [320, 390, 768, 1280]) expect(JSON.stringify(friezeLayout(week, 'week', width))).not.toContain('null')
  })

  test('use a different id for each copy, and every used id exists', () => {
    const { container } = render(
      <>
        <Frieze days={week} variant="week" />
        <Frieze days={week} variant="week" />
        <Figure pose="walk" mode="half" />
        <Figure pose="walk" mode="half" />
        <PlateDrawing />
        <PlateDrawing />
        <WaveMeter label="Eaten, about" value={5} target={10} />
        <WaveMeter label="Eaten, about" value={5} target={10} />
        <Logo />
        <Logo />
        <LoadingScreen />
      </>,
    )
    const ids = [...container.querySelectorAll('[id]')].map((el) => el.id)
    expect(new Set(ids).size).toBe(ids.length)
    const used = [...container.innerHTML.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1])
    expect(used.length).toBeGreaterThan(8)
    for (const id of used) expect(ids).toContain(id)
  })

  test('are hidden from screen readers unless they have a label', () => {
    render(<Figure pose="squat" label="Person doing a squat" />)
    expect(screen.getByRole('img', { name: 'Person doing a squat' })).toBeInTheDocument()
    const { container } = render(<FoodDrawing kind="egg" />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('Frieze', () => {
  test('says each day and its state in text', () => {
    render(<Frieze days={week} variant="week" />)
    const days = within(screen.getByRole('list', { name: 'This week' })).getAllByRole('listitem')
    expect(days.map((d) => d.textContent)).toEqual([
      'Mon, Done', 'Tue, Missed', 'Wed, Today', 'Thu, Rest', 'Fri, Legs', 'Sat, Usual plan', 'Sun, Rest',
    ])
    expect(days[2]).toHaveAttribute('aria-current', 'date')
  })

  test('gives the picture a full label when the day names are hidden', () => {
    render(<Frieze days={week.slice(1, 4)} variant="today" hideLabels />)
    expect(screen.getByRole('img')).toHaveAccessibleName('Yesterday, today and tomorrow: Tue, missed; Wed, today; Thu, rest')
  })

  test('sews up to the middle of today, then all of today once done', () => {
    const before = friezeLayout(week, 'week', 390)
    const today = before.slots[2]
    expect(before.edge).toBeCloseTo(today.x + today.w / 2)
    const { edge } = friezeLayout(weekDone, 'week', 390)
    expect(Math.abs(edge - today.x - today.w)).toBeLessThan(10)
  })

  test('knows a past rest day from a future one', () => {
    expect(whenOf(week)).toEqual(['past', 'past', 'today', 'future', 'future', 'future', 'future'])
    const rest: FriezeDay = { label: 'Sun', pose: 'rest', state: 'rest' }
    expect(whenOf([{ ...rest, state: 'done' }, rest])).toEqual(['past', 'past'])
    expect(whenOf([rest, { ...rest, state: 'upcoming' }])).toEqual(['future', 'future'])
    expect(whenOf([rest, { ...rest, isToday: true }, rest])).toEqual(['past', 'today', 'future'])
  })

  test('day columns fill the width and are at least 44 px wide', () => {
    for (const width of [320, 360, 390, 768, 1280]) {
      const { slots, k } = friezeLayout(week, 'week', width)
      expect(slots.reduce((sum, s) => sum + s.w, 0) * k).toBeCloseTo(width, -1)
      for (const slot of slots) expect(slot.w * k).toBeGreaterThanOrEqual(44)
    }
  })

  test('people do not touch the day next to them', () => {
    for (const width of [320, 360, 390, 768, 1280]) for (const pose of POSES) for (const variant of ['week', 'today'] as const) {
      const days = (variant === 'week' ? week : week.slice(1, 4)).map((d) => ({ ...d, pose }))
      for (const { w, figure } of friezeLayout(days, variant, width).slots) {
        const { left, right } = poseShape(figure!.shape).box
        expect((right - left) * figure!.scale, `${pose} at ${width}`).toBeLessThan(w * 0.96)
      }
    }
  })

  test('sews on when a day becomes done, but not for reduced motion', () => {
    const frame = vi.fn(() => 1)
    vi.stubGlobal('requestAnimationFrame', frame)
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const still = render(<Frieze days={week} variant="week" />)
    still.rerender(<Frieze days={weekDone} variant="week" />)
    expect(frame).not.toHaveBeenCalled()
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    const moving = render(<Frieze days={week} variant="week" />)
    expect(frame).not.toHaveBeenCalled()
    moving.rerender(<Frieze days={weekDone} variant="week" />)
    expect(frame).toHaveBeenCalledTimes(1)
  })

  test('lets a person choose a day', async () => {
    const choose = vi.fn()
    render(<Frieze days={week} variant="week" onSelectDay={choose} selected={2} />)
    expect(screen.getByRole('button', { name: 'Wed, Today' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Fri, Legs' }))
    expect(choose).toHaveBeenCalledWith(4)
  })

  test('works with no days and with days that have no plan', () => {
    expect(() => render(<Frieze days={[]} variant="week" />)).not.toThrow()
    render(<Frieze days={[{ label: 'Mon', pose: null, state: 'expected', note: 'No plan' }]} variant="week" label="Plan" />)
    expect(screen.getByText('No plan')).toBeInTheDocument()
  })
})

describe('the four day states', () => {
  const day = (state: FriezeDay['state']): FriezeDay[] => [
    { label: 'Tue', pose: 'squat', state: 'done' },
    { label: 'Wed', pose: 'squat', state, isToday: state === 'today' || state === 'rest' },
  ]
  /** Shapes only: without colours, so the difference does not depend on seeing colour. */
  const shapes = (node: React.ReactNode) => renderToStaticMarkup(node).replace(/ (fill|stroke|opacity)="[^"]*"/g, '')

  test('marks differ by shape, not only by colour', () => {
    const marks = (['done', 'missed', 'today', 'rest', 'upcoming', 'expected'] as const).map((state) => shapes(<DayMark state={state} label={null} />))
    expect(new Set(marks).size).toBe(marks.length)
  })

  test('done is sewn, missed is unpicked with loose thread, and today has a needle', () => {
    const { container } = render(<Frieze days={day('today')} variant="week" />)
    expect(container.querySelectorAll('clipPath')).toHaveLength(1)
    const needle = 'M0 0L14 -1.6L34 -2.2'
    const loose = 'c3 -4 8 -3 9 1'
    const html = (state: FriezeDay['state']) => renderToStaticMarkup(<Frieze days={day(state)} variant="week" />)
    expect(html('today')).toContain(needle)
    expect(html('done')).not.toContain(needle)
    expect(html('missed')).toContain(loose)
    expect(html('missed')).not.toContain(needle)
    expect(html('done')).not.toContain(loose)
  })

  test('today never looks finished: a clear part is still to sew in every pose', () => {
    for (const pose of POSES) {
      const { slots, edge } = friezeLayout([{ label: 'Wed', pose, state: 'today' }], 'today', 390)
      const { shape, x, scale } = slots[0].figure!
      const { left, right } = poseShape(shape).box
      const share = (edge - x - left * scale) / ((right - left) * scale)
      expect(share, pose).toBeGreaterThan(0.3)
      expect(share, pose).toBeLessThan(0.75)
    }
  })

  test('figures differ by shape in every mode', () => {
    const modes = (['painted', 'half', 'faded', 'outline'] as const).map((mode) => shapes(<Figure pose="squat" mode={mode} />))
    expect(new Set(modes).size).toBe(4)
  })

  test('a week and a month stay light enough for a phone', () => {
    const { container } = render(
      <>
        <Frieze days={week.map((d) => ({ ...d, state: 'done' }))} variant="week" />
        {Array.from({ length: 31 }, (_, i) => <DayMark key={i} state="done" seed={i} />)}
      </>,
    )
    expect(container.querySelectorAll('svg *').length).toBeLessThan(1500)
  })
})

describe('DayMark', () => {
  test('says its state, or nothing when told so', () => {
    render(<DayMark state="missed" />)
    expect(screen.getByRole('img', { name: 'Missed' })).toBeInTheDocument()
    const { container } = render(<DayMark state="done" label={null} />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  test('draws past and future rest days differently', () => {
    const html = (future: boolean) => renderToStaticMarkup(<DayMark state="rest" future={future} />)
    expect(html(true)).not.toBe(html(false))
  })
})

describe('meters', () => {
  test('stay between empty and full', () => {
    expect(fillShare(0, 100)).toBe(0)
    expect(fillShare(-5, 100)).toBe(0)
    expect(fillShare(50, 100)).toBe(0.5)
    expect(fillShare(900, 100)).toBe(1)
    expect(fillShare(10, 0)).toBe(0)
    expect(fillShare(Number.NaN, 100)).toBe(0)
  })

  test('around: the zone is always fully visible and a high value stays inside', () => {
    const calm = aroundScale(1200, 1700, 1900)
    expect(calm.from).toBeGreaterThan(0.5)
    expect(calm.to).toBeLessThan(1)
    expect(calm.value).toBeLessThan(calm.from)
    const over = aroundScale(9000, 1700, 1900)
    expect(over.value).toBe(1)
    expect(over.to).toBeLessThan(1)
  })

  test('show real numbers in text, also above the target', () => {
    render(<WaveMeter label="Eaten, about" value={3000} target={2550} />)
    expect(screen.getByText('3,000')).toBeInTheDocument()
    expect(screen.getByText(/of 2,550 kcal/)).toBeInTheDocument()
  })

  test('around names the zone and never praises or warns', () => {
    const { container, rerender } = render(<WaveMeter mode="around" label="Eaten, about" value={900} target={1800} />)
    expect(container).toHaveTextContent('Aim for 1,700 to 1,900 kcal')
    rerender(<WaveMeter mode="around" label="Eaten, about" value={2600} target={1800} low={1750} high={1900} />)
    expect(container).toHaveTextContent('Aim for 1,750 to 1,900 kcal')
    expect(container.textContent).not.toMatch(/left|over|good|great|too much/i)
  })

  test('can show a range and a label without the text row', () => {
    render(<LeafMeter label="Protein, about" value={[36, 46]} target={95} hideText />)
    expect(screen.getByRole('img')).toHaveAccessibleName('Protein, about 36 to 46 of 95 g')
  })
})

describe('PaintButton', () => {
  test('is a real button that does not send a form by accident', async () => {
    const press = vi.fn()
    render(<PaintButton onClick={press}>Save meal</PaintButton>)
    const button = screen.getByRole('button', { name: 'Save meal' })
    expect(button).toHaveAttribute('type', 'button')
    await userEvent.click(button)
    expect(press).toHaveBeenCalledTimes(1)
  })

  test('busy keeps focus, says so, and ignores presses and form sending', () => {
    const press = vi.fn()
    const send = vi.fn((e: { preventDefault: () => void }) => e.preventDefault())
    render(
      <form onSubmit={send}>
        <PaintButton type="submit" busy busyLabel="Saving" onClick={press}>Save meal</PaintButton>
      </form>,
    )
    const button = screen.getByRole('button', { name: 'Saving' })
    act(() => button.focus())
    expect(button).toHaveFocus()
    expect(button).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(button)
    expect(press).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  test('disabled cannot be pressed', async () => {
    const press = vi.fn()
    render(<PaintButton disabled onClick={press}>Save meal</PaintButton>)
    await userEvent.click(screen.getByRole('button'))
    expect(press).not.toHaveBeenCalled()
  })
})

describe('PaintField', () => {
  test('links label, help and error', () => {
    render(<PaintField label="Weight now" unit="kg" help="Without shoes" error="Enter a number" inputMode="decimal" />)
    const input = screen.getByRole('textbox', { name: 'Weight now' })
    expect(input).toHaveAccessibleDescription('kg Without shoes Enter a number')
    expect(input).toBeInvalid()
  })

  test('can be a list or a long text', () => {
    render(
      <Sea>
        <PaintField as="select" label="Activity"><option>Sitting</option></PaintField>
        <PaintField as="textarea" label="What did you eat?" />
      </Sea>,
    )
    expect(screen.getByRole('combobox', { name: 'Activity' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'What did you eat?' }).tagName).toBe('TEXTAREA')
  })
})

test('PaintChoice is a real radio with help text', async () => {
  render(
    <>
      <PaintChoice name="goal" value="gain" label="Gain weight" help="Eat a little more" defaultChecked />
      <PaintChoice name="goal" value="lose" label="Lose weight" />
    </>,
  )
  await userEvent.click(screen.getByText('Lose weight'))
  expect(screen.getByRole('radio', { name: 'Lose weight' })).toBeChecked()
  expect(screen.getByRole('radio', { name: 'Gain weight' })).not.toBeChecked()
  expect(screen.getByRole('radio', { name: 'Gain weight' })).toHaveAccessibleDescription('Eat a little more')
})

describe('Logo', () => {
  test('has the name as text or as a label, once', () => {
    const { rerender } = render(<Logo />)
    expect(screen.getByRole('img', { name: 'Evexia' })).toBeInTheDocument()
    rerender(<Logo withName />)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('Evexia')).toBeInTheDocument()
  })

  test('uses the simple drawing for small sizes', () => {
    render(<Logo size={24} />)
    render(<Logo size={64} />)
    const [little, big] = screen.getAllByRole('img').map((el) => el.getAttribute('src'))
    expect(little).toMatch(/small/)
    expect(big).not.toMatch(/small/)
  })

  test('stands on a linen patch on dark cloth', () => {
    const { container } = render(<Sea><Logo /></Sea>)
    expect(container.querySelector('.art-logo-mark .art-patch')).toBeInTheDocument()
  })

  test('the svg files need nothing from outside', () => {
    for (const file of [logo, logoSmall]) {
      expect(file).toContain('xmlns="http://www.w3.org/2000/svg"')
      expect(file).not.toMatch(/<text|href|var\(|currentColor|NaN/)
    }
  })
})

describe('LoadingScreen', () => {
  test('tells what is happening', () => {
    const { rerender } = render(<LoadingScreen message="Loading your day" />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading your day')
    rerender(<LoadingScreen message="Loading your day" slow />)
    expect(screen.getByRole('status')).toHaveTextContent('Waking up the server. This can take about a minute.')
  })

  test('does not move for reduced motion', () => {
    const frame = vi.fn(() => 1)
    vi.stubGlobal('requestAnimationFrame', frame)
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    render(<LoadingScreen />)
    expect(frame).not.toHaveBeenCalled()
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    render(<LoadingScreen />)
    expect(frame).toHaveBeenCalled()
  })
})
