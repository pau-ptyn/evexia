import { useSize, useSurface, useSvgId } from './hooks'
import { aroundScale, fillShare, formatAmount, middleOf, type Amount } from './meterMaths'
import { CrossStitch, Line, Needle, Satin } from './Paint'
import { C, PALE, T, type Thread } from './palette'
import { cached, clamp, curve, line, patchShape, round, type Point } from './paths'
import { chart, dotted, lay } from './stitch'

const BORDER = ['#..........#..', '##...oo...##..', '.##.o##o.##...', '..###..###....', '...##..##.....', 'rrrrrrrrrrrrrr']
/** Half a leaf above and half a leaf below the middle of an 18 x 14 box. */
const leafHalf = (k: number): Point[] => [[2, 7], [9, 7 + k * 6.8], [17, 7 + k * 3], [11, 7 + k * 0.6]]
const leaves = cached(() => ({
  top: lay(curve(leafHalf(-1), true, 3), -50, 1.5),
  low: lay(curve(leafHalf(1), true, 3), 50, 1.5),
  plan: line(curve(leafHalf(-1), true, 3)) + line(curve(leafHalf(1), true, 3)),
}))
const ON_NAVY: Record<string, Thread> = { '#': T.cream, o: T.gold, r: T.gold }
const ON_LINEN: Record<string, Thread> = { '#': T.blue, o: T.gold, r: T.red }

interface MeterText {
  /** Text at the left, such as "Eaten, about". */
  label: string
  /** One number, or [low, high] for an estimate. The stitches end in the middle of the range. */
  value: Amount
  target: number
  unit?: string
  /** Leave out the text row. The drawing then gets a text label. */
  hideText?: boolean
  className?: string
}

interface MeterDrawing {
  kind: 'wave' | 'leaf'
  share: number
  zone?: { from: number; to: number }
  label?: string
}

/** A border that is sewn from the left. What is left to sew is a printed chart. */
function Meter({ kind, share, zone, label }: MeterDrawing) {
  const id = useSvgId()
  const sea = useSurface() === 'sea'
  const wave = kind === 'wave'
  const h = wave ? 20 : 14
  const [ref, { width: w }] = useSize<HTMLDivElement>(350, h)
  // One pattern tile is one motif, stretched a little so that a whole number of motifs fits.
  const unit = wave ? 50 : 54.6
  const n = Math.max(1, Math.round(w / unit))
  const k = w / n / unit
  const cell = unit / 14
  // Sew at least one stitch for any food, and stop between two stitches.
  const steps = wave ? n * 14 : n * 3
  const done = share <= 0 ? 0 : clamp(Math.round(share * steps), 1, steps)
  const end = (w * done) / steps
  const pad = zone ? 6 : 0
  const dots = sea ? T.cream[0] : '#5C6B8A'
  const box = zone && patchShape(w * zone.from - 3, -4.6, w * (zone.to - zone.from) + 6, h + 9.2, 4, 0.4, 5)
  const tile = { width: unit, height: h, patternUnits: 'userSpaceOnUse' as const, patternTransform: `scale(${k.toFixed(4)},1)` }
  const sewn = chart(BORDER, cell, 0, (h - cell * 6) / 2)
  const needle = !zone && share > 0 && share < 1 && end + 46 < w
  return (
    <div ref={ref}>
      <svg width="100%" height={h + pad * 2} viewBox={`0 ${-pad} ${w} ${h + pad * 2}`} style={{ display: 'block', overflow: 'visible' }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
        <defs>
          <pattern id={`${id}a`} {...tile}>
            {wave ? (
              <Line d={dotted(BORDER, cell, 0, (h - cell * 6) / 2)} stroke={dots} strokeWidth={1.5} />
            ) : (
              [0, 1, 2].map((i) => <Line key={i} d={leaves().plan} transform={`translate(${i * 18.2},0)`} stroke={dots} strokeWidth={1} strokeDasharray="2.4 2" />)
            )}
          </pattern>
          <pattern id={`${id}b`} {...tile}>
            {wave
              ? Object.entries(sewn).map(([letter, c]) => <CrossStitch key={letter} crosses={c} colour={(sea ? ON_NAVY : ON_LINEN)[letter]} cell={cell} />)
              : [T.gold, T.red, T.gold].map((colour, i) => (
                  <g key={i} transform={`translate(${i * 18.2},0)`}>
                    <Satin laid={leaves().top} colour={colour} edge={null} />
                    <Satin laid={leaves().low} colour={T.green} edge={null} />
                  </g>
                ))}
          </pattern>
        </defs>
        {box && <path d={line(box)} fill={sea ? '#6B5426' : '#F5D68F'} stroke={sea ? T.gold[1] : C.ochreD} strokeWidth={1.6} strokeDasharray="4.5 2.4" strokeLinecap="round" />}
        <rect x={end} width={Math.max(0, w - end)} height={h} fill={`url(#${id}a)`} />
        {done > 0 && <rect width={end} height={h} fill={`url(#${id}b)`} />}
        {needle && (
          <g transform={`translate(${round(end + 1)},${wave ? 15 : 8})`}>
            <Needle thread={sea ? PALE[1] : T.blue[1]} turn={-8} scale={wave ? 0.62 : 0.5} />
          </g>
        )}
      </svg>
    </div>
  )
}

function TextRow({ label, value, after }: { label: string; value: Amount; after: string }) {
  return (
    <p className="art-meter-row">
      <span>{label}</span>{' '}
      <span>
        <b>{formatAmount(value)}</b> <span>{after}</span>
      </span>
    </p>
  )
}

export type WaveMeterProps = MeterText &
  (
    | { /** Stitches grow to the target. For gaining. */ mode?: 'fill' }
    | {
        /** A calm zone to stay in. For losing. Less is never shown as better and more is not an alarm. */
        mode: 'around'
        /** Zone limits. The default is the target minus and plus 100. */
        low?: number
        high?: number
      }
  )

export function WaveMeter(props: WaveMeterProps) {
  const { label, value, target, unit = 'kcal', hideText, className } = props
  if (props.mode === 'around') {
    const { low = target - 100, high = target + 100 } = props
    const { value: share, from, to } = aroundScale(middleOf(value), low, high)
    const aim = `Aim to stay around ${formatAmount([low, high])} ${unit}`
    return (
      <div className={className}>
        {!hideText && <TextRow label={label} value={value} after={unit} />}
        <Meter kind="wave" share={share} zone={{ from, to }} label={hideText ? `${label} ${formatAmount(value)} ${unit}. ${aim}` : undefined} />
        {!hideText && <p className="art-meter-aim">{aim}</p>}
      </div>
    )
  }
  const after = `of ${formatAmount(target)} ${unit}`
  return (
    <div className={className}>
      {!hideText && <TextRow label={label} value={value} after={after} />}
      <Meter kind="wave" share={fillShare(middleOf(value), target)} label={hideText ? `${label} ${formatAmount(value)} ${after}` : undefined} />
    </div>
  )
}

export type LeafMeterProps = MeterText

/** Leaf chain, used for protein. */
export function LeafMeter({ label, value, target, unit = 'g', hideText, className }: LeafMeterProps) {
  const after = `of ${formatAmount(target)} ${unit}`
  return (
    <div className={className}>
      {!hideText && <TextRow label={label} value={value} after={after} />}
      <Meter kind="leaf" share={fillShare(middleOf(value), target)} label={hideText ? `${label} ${formatAmount(value)} ${after}` : undefined} />
    </div>
  )
}
