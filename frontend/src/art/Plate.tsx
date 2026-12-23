import { memo } from 'react'
import { FoodArt } from './FoodArt'
import type { FoodKind } from './foodPaths'
import { useSize, useSvgId } from './hooks'
import { Bird, Carnation } from './motifs'
import { Band, CrossStitch, Satin } from './Paint'
import { C, T } from './palette'
import { cached, clamp, curve } from './paths'
import { chart, lay } from './stitch'

export interface FoodDrawingProps {
  kind: FoodKind
  /** Width and height in px. */
  size?: number
  label?: string
  className?: string
}

export const FoodDrawing = memo(function FoodDrawing({ kind, size = 48, label, className }: FoodDrawingProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 48 48" style={{ display: 'block', flex: 'none' }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <FoodArt kind={kind} cx={24} cy={24.5} r={22} />
    </svg>
  )
})

/** Places on the plate, by how many foods there are: x, y and half width. The middle is 0,0. */
const SPOTS: Record<number, readonly (readonly [number, number, number])[]> = {
  0: [],
  1: [[0, 0, 56]],
  2: [[-34, -18, 40], [30, 22, 41]],
  3: [[-31, -21, 40], [35, -26, 29], [8, 28, 43]],
}

const circle = (r: number) => `M${-r} 0A${r} ${r} 0 1 1 ${r} 0A${r} ${r} 0 1 1 ${-r} 0`

const rim = cached(() => ({
  gold: lay(curve([[0, -7], [5, 0], [0, 8], [-5, 0]], true, 3), 0, 1.5),
  petals: [-50, 50, 0].map((turn) => ({ turn, laid: lay(curve([[0, 4], [-3.6, -3], [0, -9], [3.6, -3]], true, 3), 90, 1.5) })),
  leaf: lay(curve([[-11, 3], [-4, 4], [0, 8], [4, 4], [11, 3], [0, 10]], true, 3), 0, 1.5),
}))

export interface PlateDrawingProps {
  /** Up to 3 foods are drawn. The default is rice, egg and stew. An empty list draws an empty plate. */
  foods?: readonly FoodKind[]
  label?: string
  /** The most height in px. A low picture gets more birds and flowers at the sides. */
  maxHeight?: number
  className?: string
}

const DEFAULT_FOODS: readonly FoodKind[] = ['rice', 'egg', 'meat']

/** Full-width picture of an embroidered plate between two birds. */
export const PlateDrawing = memo(function PlateDrawing({ foods = DEFAULT_FOODS, label = 'Drawing of a plate of food', maxHeight = Infinity, className }: PlateDrawingProps) {
  const id = useSvgId()
  const [ref, { width }] = useSize<HTMLDivElement>(390, 256)
  const k = Math.min(clamp(width / 390, 0.82, 1.3), maxHeight / 256)
  const w = Math.max(390, Math.round(width / k))
  const middle = w / 2
  const shown = foods.slice(0, 3)
  const cell = 3.42
  const border = chart(['#.o.', '.#.#'].map((r) => r.repeat(Math.ceil(w / cell / 4))), cell, 0, 247)
  const { gold, petals, leaf } = rim()
  const sides = w > 620 ? [147, 235] : [147]
  return (
    <div ref={ref} className={className}>
      <svg width="100%" viewBox={`0 0 ${w} 256`} style={{ display: 'block' }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
        <defs>
          <g id={`${id}a`}>
            {petals.map(({ turn, laid }, i) => <g key={turn} transform={`rotate(${turn} 0 4)`}><Satin laid={laid} colour={i === 2 ? T.rose : T.red} edge={null} /></g>)}
            <Satin laid={leaf} colour={T.green} edge={null} />
          </g>
          <g id={`${id}b`}>
            <Satin laid={gold} colour={T.gold} edge={null} />
            <path d="M0 -4V5" stroke={T.red[1]} strokeWidth={1.4} strokeDasharray="3 1" />
          </g>
          <g id={`${id}c`}><Bird /></g>
          <g id={`${id}d`}><Carnation /></g>
        </defs>
        {sides.flatMap((x, i) => [-1, 1].map((side) => (
          <g key={side * x}>
            <use href={`#${id}c`} transform={`translate(${middle + side * x},${i ? 128 : 46}) scale(${side * -0.88},.88)`} />
            <use href={`#${id}d`} transform={`translate(${middle + side * (x + 12)},${i ? 40 : 186}) rotate(${side * 8})`} />
          </g>
        )))}
        <g transform={`translate(${middle},122)`}>
          <circle r={117} fill={C.plasterHi} />
          <Band d={circle(112.5)} colour={T.blue} width={8} />
          <Band d={circle(105)} colour={T.red} width={2.8} />
          <Band d={circle(81)} colour={T.blue} width={3.2} />
          {Array.from({ length: 16 }, (_, i) => <use key={i} href={`#${id}${i % 2 ? 'b' : 'a'}`} transform={`rotate(${i * 22.5}) translate(0,-93)`} />)}
          {shown.map((kind, i) => {
            const [cx, cy, r] = SPOTS[shown.length][i]
            return <FoodArt key={i} kind={kind} cx={cx} cy={cy} r={r} />
          })}
        </g>
        <CrossStitch crosses={border['#']} colour={T.blue} cell={cell} />
        <CrossStitch crosses={border.o} colour={T.red} cell={cell} />
      </svg>
    </div>
  )
})
