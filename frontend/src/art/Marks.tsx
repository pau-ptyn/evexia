import { memo } from 'react'
import { STATE_WORDS, type DayState } from './friezeLayout'
import { CameraArt, Carnation } from './motifs'
import { CrossStitch, Line } from './Paint'
import { PALE, T } from './palette'
import { chart, dotted, LOOSE } from './stitch'

export interface DayMarkProps {
  state: DayState
  /** Only for rest days: a day that has not come yet is not stitched. */
  future?: boolean
  /** Changes the colour of the bird, so marks next to each other differ. The day number works well. */
  seed?: number
  width?: number
  /** Text for screen readers. The default is the state. Use null when the text is already there. */
  label?: string | null
  className?: string
}

const BIRD = ['.....##..', '#....###o', '##..####.', '.######..', '..#####..', '...o.o...']
const FLOWER = ['..r.r..', '.rrorr.', '..rrr..', '...g...', '.g.g.g.', '..ggg..']
/** Only the outside of the bird, for a day that follows the usual plan. */
const TRACE = ['.....##..', '#....#.#o', '##..#..#.', '.#....#..', '..#####..', '...o.o...']
const BIRDS = [T.blue, T.red, T.green]
const S = 2.6
const X = 3.3
const FX = 6

/** done: a stitched bird. today: half a bird. missed: holes and a loose thread. rest: a flower. Coming days are printed dots. */
export const DayMark = memo(function DayMark({ state, future, seed = 3, width = 30, label = STATE_WORDS[state], className }: DayMarkProps) {
  const bird = chart(BIRD, S, X, 0, state === 'today' ? 'left' : state === 'missed' ? 'few' : 'all')
  const flower = chart(FLOWER, S, FX, 0)
  return (
    <svg className={className} width={width} height={(width * 16) / 30} viewBox="0 0 30 16" style={{ display: 'block', marginInline: 'auto' }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {(state === 'done' || state === 'today') && (
        <>
          <CrossStitch crosses={bird['#']} colour={state === 'today' ? T.red : BIRDS[seed % 3]} cell={S} />
          <CrossStitch crosses={bird.o} colour={T.gold} cell={S} />
        </>
      )}
      {state === 'missed' && (
        <>
          <Line d={bird['#'].dots + bird.o.dots} stroke="#8A7550" strokeWidth={1.1} />
          <Line d={bird['#'].under + bird['#'].over} stroke={PALE[0]} strokeWidth={0.9} />
          <Line d={`M17 10${LOOSE}`} stroke="#7A6440" strokeWidth={1.2} />
        </>
      )}
      {state === 'rest' &&
        (future ? (
          <Line d={dotted(FLOWER, S, FX, 0)} stroke={T.red[1]} strokeWidth={1.3} />
        ) : (
          <>
            <CrossStitch crosses={flower.r} colour={T.red} cell={S} />
            <CrossStitch crosses={flower.o} colour={T.gold} cell={S} />
            <CrossStitch crosses={flower.g} colour={T.green} cell={S} />
          </>
        ))}
      {state === 'upcoming' && <Line d={dotted(BIRD, S, X, 0)} stroke="#4D5E85" strokeWidth={1.3} />}
      {state === 'expected' && <Line d={dotted(TRACE, S, X, 0)} stroke="#4D5E85" strokeWidth={1.1} />}
    </svg>
  )
})

export interface CameraDrawingProps {
  size?: number
  label?: string
  className?: string
}

/** Stitched camera with a gold ring around the lens. */
export const CameraDrawing = memo(function CameraDrawing({ size = 56, label, className }: CameraDrawingProps) {
  return (
    <svg className={className} width={size} height={(size * 50) / 56} viewBox="0 0 56 50" style={{ display: 'block', flex: 'none' }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <CameraArt />
    </svg>
  )
})

/** A stitched carnation, only for decoration. */
export const Flower = memo(function Flower({ height = 46, className }: { height?: number; className?: string }) {
  return (
    <svg className={className} width={(height * 32) / 46} height={height} viewBox="-16 -15 32 46" aria-hidden="true">
      <Carnation />
    </svg>
  )
})

export type NavIconName = 'today' | 'calendar' | 'progress' | 'settings' | 'back' | 'close' | 'add' | 'search'

export interface NavIconProps {
  name: NavIconName
  size?: number
  /** Only when no text is next to the icon. */
  label?: string
  className?: string
}

/** Cross stitch charts: sun over the sea, days of a month, a climbing twig, an island star. */
const ICONS: Record<NavIconName, readonly string[]> = {
  today: ['....#....', '#...#...#', '.#.....#.', '...###...', '..#####..', '..#####..', '.........', '#########'],
  calendar: ['##.##.##', '##.##.##', '........', '##.##.##', '##.##.##', '........', '##.##...', '##.##...'],
  progress: ['......##', '.....###', '.##..#..', '.###.#..', '...##...', '...#.##.', '..#..##.', '.#......', '#.......'],
  settings: ['...#.#...', '..##.##..', '.###.###.', '##.###.##', '...#.#...', '##.###.##', '.###.###.', '..##.##..', '...#.#...'],
  back: ['...##', '..##.', '.##..', '##...', '.##..', '..##.', '...##'],
  close: ['#.....#', '##...##', '.##.##.', '..###..', '.##.##.', '##...##', '#.....#'],
  add: ['..##..', '..##..', '######', '######', '..##..', '..##..'],
  search: ['..###...', '.#...#..', '#.....#.', '#.....#.', '#.....#.', '.#...#..', '..###.#.', '.......#'],
}

/** Cross stitch in the current text colour. */
export const NavIcon = memo(function NavIcon({ name, size = 32, label, className }: NavIconProps) {
  const rows = ICONS[name]
  const cell = Math.min(3.3, 29 / rows.length)
  const c = chart(rows, cell, 16 - (rows[0].length * cell) / 2, 16 - (rows.length * cell) / 2)['#']
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 32 32" style={{ display: 'block', flex: 'none' }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <Line d={c.under + c.over} stroke="currentColor" strokeWidth={cell * 0.4} />
    </svg>
  )
})
