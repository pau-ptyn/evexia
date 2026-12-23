import { memo } from 'react'
import { Line, Satin } from './Paint'
import { C, PALE, T, type Thread } from './palette'
import { round } from './paths'
import { eyeShape, poseShape, stitchedPose, type Cloth, type Hair, type PoseShape } from './poses'
import { chart, LOOSE } from './stitch'

const PLAIN = { shoe: T.dark, sock: T.cream, sleeve: T.cream, skin: T.skin, hair: T.dark, block: T.brown, iron: T.night, stone: T.stone, headband: T.red, sash: T.gold }
/** Two island dresses. */
const DRESS: Record<Hair, Record<Cloth, Thread>> = {
  short: { ...PLAIN, vest: T.red, hose: T.blue },
  bun: { ...PLAIN, vest: T.green, hose: T.red },
}
const FLOWER = ['#.#', '.#.', '#.#']

/** sewn: finished. plan: running stitch only. unpicked: needle holes with a little thread left. */
export type FigureLook = 'sewn' | 'plan' | 'unpicked'

interface FigureArtProps {
  shape: PoseShape
  hair?: Hair
  look: FigureLook
  /** Size on the screen of one drawing unit. Keeps threads the same thickness for small and large people. */
  scale?: number
}

/** One stitched person. Use inside an svg. */
export const FigureArt = memo(function FigureArt({ shape, hair, look, scale = 1 }: FigureArtProps) {
  const g = poseShape(shape)
  const who = hair ?? g.hair
  const dress = DRESS[who]
  const gap = scale > 2 ? 0.95 : scale > 1.25 ? 1.15 : 1.6
  const parts = stitchedPose(shape, gap).filter((_, i) => i !== g.bun || who === 'bun')
  const px = 1 / Math.max(0.7, Math.min(scale, 1.8))

  if (look !== 'sewn') {
    const plan = look === 'plan'
    const edge = plan
      ? { stroke: '#3F557F', strokeWidth: 1.25 * px, strokeDasharray: `${3 * px} ${2.1 * px}` }
      : { stroke: '#7F6843', strokeWidth: 1.6 * px, strokeDasharray: `.1 ${3 * px}`, strokeLinecap: 'round' as const }
    return (
      <g>
        {parts.map((part, i) =>
          !plan && (part.cloth === 'shoe' || part.cloth === 'sock') ? (
            <g key={i}>
              <path d={part.shape} fill={PALE[1]} />
              <path d={part.dark} stroke={PALE[0]} strokeWidth={gap * 0.8} />
            </g>
          ) : (
            <path key={i} d={part.shape} fill={plan ? '#F3EBD8' : '#EADFC6'} strokeLinejoin="round" {...edge} />
          ),
        )}
        {g.band && <Line d={g.band} {...edge} />}
        {plan ? (
          <path d={eyeShape(shape)} fill="#3F557F" />
        ) : (
          g.loose.map(([x, y], i) => (
            <Line key={i} d={`M${round(x)} ${round(y)}${LOOSE}`} transform={`rotate(${i ? 25 : 80} ${round(x)} ${round(y)})`} stroke={dress[i ? 'hose' : 'vest'][1]} strokeWidth={1.4 * px} />
          ))
        )}
      </g>
    )
  }

  const chest = chart(FLOWER, 3, round(g.chest[0] - 4.5), round(g.chest[1] - 4.5))['#']
  return (
    <g>
      {parts.map((part, i) => (
        <g key={i}>
          <Satin laid={part} colour={dress[part.cloth]} thread={gap * 0.72} edgeWidth={1.15 * px} />
          {part.cloth === 'vest' && <Line d={chest.under + chest.over} stroke={C.plasterHi} strokeWidth={1.1} />}
        </g>
      ))}
      <path d={eyeShape(shape)} fill={C.ink} />
      {g.band && <Line d={g.band} stroke={T.gold[1]} strokeWidth={2.2} strokeDasharray="4 .6" />}
    </g>
  )
})
