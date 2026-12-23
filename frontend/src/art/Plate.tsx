import { memo } from 'react'
import { C } from './palette'
import { FoodArt } from './FoodArt'
import { useSize, useSvgId } from './hooks'
import { Fill, Line } from './Paint'
import { plateRing, type FoodKind } from './foodPaths'
import { clamp, random, round, smooth, streaks, type Point } from './paths'

export interface FoodDrawingProps {
  kind: FoodKind
  /** Width and height in px. */
  size?: number
  label?: string
  className?: string
}

export const FoodDrawing = memo(function FoodDrawing({ kind, size = 48, label, className }: FoodDrawingProps) {
  const r = kind === 'meat' ? 23 : kind === 'rice' || kind === 'egg' ? 20 : 22
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 48 48" style={{ display: 'block', flex: 'none' }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <FoodArt kind={kind} cx={24} cy={24.5} r={r} />
    </svg>
  )
})

const LEAF = 'M-20,196C40,70 200,-8 412,18C410,120 300,236 120,244C60,246 10,232 -20,196Z'
const VEINS = Array.from({ length: 17 }, (_, i) => {
  const x = 20 + i * 22
  const y = round(188 - i * 9.6)
  return `M${x},${y}q${10 + i},${round(-26 - i * 0.6)} 34,${round(-46 - Math.sin(i / 5) * 14)}M${x},${y}q26,8 44,${round(36 + Math.sin(i / 5) * 20)}`
}).join('')
const RIM = 'M-8,8C-4,8 -3,0 2,0C7,0 7,6 3,6C1,6 1,4 2,3C-1,3 -1,8 8,8Z'

/** Places on the plate, by how many foods there are: x, y and half width. */
const SPOTS: Record<number, readonly (readonly [number, number, number])[]> = {
  0: [],
  1: [[200, 124, 58]],
  2: [[162, 104, 37], [235, 145, 38]],
  3: [[161, 105, 43], [236, 86, 30], [217, 151, 46]],
}

export interface PlateDrawingProps {
  /** Up to 3 foods are drawn. The default is rice, egg and stew. An empty list draws an empty plate. */
  foods?: readonly FoodKind[]
  label?: string
  className?: string
}

const DEFAULT_FOODS: readonly FoodKind[] = ['rice', 'egg', 'meat']

/** Full-width picture of a plate on a banana leaf. */
export const PlateDrawing = memo(function PlateDrawing({ foods = DEFAULT_FOODS, label = 'Drawing of a plate of food', className }: PlateDrawingProps) {
  const id = useSvgId()
  const [ref, { width }] = useSize<HTMLDivElement>(390, 256)
  const k = clamp(width / 390, 0.82, 1.3)
  const w = Math.max(390, Math.round(width / k))
  const rr = random(9)
  const edge: Point[] = []
  for (let x = -21; x <= w + 42; x += 21) edge.push([x, 246 + rr(-4, 4)])
  const bottom = smooth(edge, false)
  const line = smooth(edge.map(([x, y]) => [x, y + 4] as const), false)
  const shift = (w - 390) / 2
  const shown = foods.slice(0, 3)
  return (
    <div ref={ref} className={className}>
      <svg width="100%" viewBox={`0 0 ${w} 256`} style={{ display: 'block' }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
        <clipPath id={`${id}a`}>
          <path d={`${bottom}L${w + 42},-5L-21,-5Z`} />
        </clipPath>
        <clipPath id={`${id}b`}>
          <path d={LEAF} />
        </clipPath>
        <g clipPath={`url(#${id}a)`}>
          <rect width={w} height={256} fill={C.ochre} />
          <Line d={streaks(0, 0, w, 252, Math.round((w * 60) / 390), 301, 60, 200)} stroke={C.ochreD} strokeWidth={4} opacity={0.32} />
          <Line d={streaks(0, 0, w, 252, Math.round((w * 40) / 390), 302, 50, 160)} stroke="#F2C876" strokeWidth={4} opacity={0.5} />
          <Line d={`M0,58Q${w / 2},50 ${w},61M0,150Q${w / 2},158 ${w},147M0,232Q${w / 2},226 ${w},236`} stroke="#8A5714" strokeWidth={1.6} opacity={0.7} />
          <g transform={`translate(${shift},0)`}>
            <Fill d={LEAF} fill="#1F4A41" transform="translate(3,6)" opacity={0.55} />
            <Fill d={LEAF} fill={C.leaf} />
            <g clipPath={`url(#${id}b)`}>
              <Line d={VEINS} stroke={C.leafL} strokeWidth={1.3} opacity={0.75} />
              <Line d="M-20,204Q180,120 412,22" stroke={C.leafL} strokeWidth={4} />
            </g>
            <Fill d={plateRing(200, 124, 103, 5)} fill="#142E30" transform="translate(4,8)" opacity={0.5} />
            <Fill d={plateRing(200, 124, 103, 5)} fill={C.plasterHi} />
            <Line d={plateRing(200, 124, 100, 6)} stroke={C.sea} strokeWidth={3} />
            {Array.from({ length: 30 }, (_, i) => (
              <path key={i} transform={`translate(200,124) rotate(${i * 12}) translate(0,-96)`} d={RIM} fill={C.sea} />
            ))}
            <Line d={plateRing(200, 124, 86, 7)} stroke={C.ochre} strokeWidth={2} />
            <Fill d={plateRing(200, 124, 83, 8)} fill="#D3DEDB" />
            <Fill d={plateRing(200, 124, 77, 9)} fill="#E2EAE5" />
            {shown.map((kind, i) => {
              const [cx, cy, r] = SPOTS[shown.length][i]
              return <FoodArt key={i} kind={kind} cx={cx} cy={cy} r={r} />
            })}
          </g>
        </g>
        <Line d={line} stroke={C.ochre} strokeWidth={2.4} />
      </svg>
    </div>
  )
})
