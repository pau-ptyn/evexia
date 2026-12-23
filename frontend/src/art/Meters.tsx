import { C } from './palette'
import { useSize, useSurface, useSvgId } from './hooks'
import { aroundScale, fillShare, formatAmount, middleOf, type Amount } from './meterMaths'
import { Fill, Line } from './Paint'
import { cached, curl, round } from './paths'

const chain = cached((kind: 'wave' | 'leaf', w: number, h: number) => {
  const n = Math.max(6, Math.round(w / (kind === 'wave' ? 23.3 : 20.6)))
  const u = w / n
  let d = ''
  for (let i = 0; i < n; i++) {
    const x = i * u
    d +=
      kind === 'wave'
        ? curl(x, 2, u, h - 5)
        : `M${round(x + 1)},${h / 2}C${round(x + u * 0.25)},0 ${round(x + u * 0.7)},1 ${round(x + u - 1)},${h / 2}C${round(x + u * 0.7)},${h - 1} ${round(x + u * 0.25)},${h} ${round(x + 1)},${h / 2}Z`
  }
  return d
})

/** Upright painted patch behind the aim. */
const zoneShape = (x: number, w: number, h: number) =>
  `M${round(x + 3)},-4.6Q${round(x + w / 2)},-5.6 ${round(x + w - 3)},-4.4Q${round(x + w)},-4 ${round(x + w - 0.4)},-1Q${round(x + w + 0.9)},${h / 2} ${round(x + w - 0.2)},${h + 1.6}Q${round(x + w)},${h + 4.4} ${round(x + w - 3)},${h + 4.4}Q${round(x + w / 2)},${h + 5.4} ${round(x + 3)},${h + 4.6}Q${round(x)},${h + 4.6} ${round(x + 0.3)},${h + 1}Q${round(x - 0.9)},${h / 2} ${round(x + 0.2)},-1.4Q${round(x)},-4.6 ${round(x + 3)},-4.6Z`

interface MeterText {
  /** Text at the left, such as "Eaten, about". */
  label: string
  /** One number, or [low, high] for an estimate. The paint ends in the middle of the range. */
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

function Meter({ kind, share, zone, label }: MeterDrawing) {
  const id = useSvgId()
  const sea = useSurface() === 'sea'
  const wave = kind === 'wave'
  const h = wave ? 20 : 14
  const [ref, { width: w }] = useSize<HTMLDivElement>(350, h)
  const d = chain(kind, w, h)
  const base = wave ? `M0,${h - 2}H${w}` : `M0,${h / 2}H${w}`
  const end = w * share
  const zoneBox = zone && { x: w * zone.from, w: w * (zone.to - zone.from) }
  const pad = zone ? 6 : 0
  return (
    <div ref={ref}>
      <svg width="100%" height={h + pad * 2} viewBox={`0 ${-pad} ${w} ${h + pad * 2}`} style={{ display: 'block' }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
        {zoneBox && (
          <Fill d={zoneShape(zoneBox.x - 3, zoneBox.w + 6, h)} fill={sea ? C.ochreD : '#EDCB83'} stroke={sea ? C.ochre : C.ochreD} strokeWidth={1.6} />
        )}
        <Line d={d + base} stroke={sea ? C.sky : C.sin} strokeWidth={1} />
        {share > 0 && (
          <>
            <clipPath id={id}>
              <path d={`M0,-2H${round(Math.max(end - 2, 1))}l3,${h * 0.3 + 2}l-3,${h * 0.3}l4,${h * 0.4 + 1}H0Z`} />
            </clipPath>
            <g clipPath={`url(#${id})`}>
              {!zone && !sea && <rect width={w} height={h} fill={C.plaster} />}
              <Fill d={d} fill={sea ? C.plasterHi : wave ? C.sea : C.leaf} />
              <Line d={base} stroke={wave ? C.ochre : C.leafL} strokeWidth={wave ? 3 : 1.6} />
            </g>
          </>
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
    | { /** Paint grows to the target. For gaining. */ mode?: 'fill' }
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
