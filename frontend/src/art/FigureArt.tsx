import { C } from './palette'
import { Fill, Line } from './Paint'
import { HEAD, poseShape, type Hair, type PoseShape } from './poses'

function Face({ colour }: { colour: string }) {
  return (
    <>
      <Line d="M2,-.6Q3.4,-1.9 5,-.7" stroke={colour} strokeWidth={0.9} />
      <circle cx={3.7} cy={-0.5} r={0.7} fill={colour} />
      <Line d="M4.4,4.1Q5,4.4 5.7,4" stroke={colour} strokeWidth={0.7} />
    </>
  )
}

const WEIGHT = 'M-6.5,-3.4h3.4v2h6.2v-2h3.4v6.8h-3.4v-2h-6.2v2h-3.4Z'

interface FigureArtProps {
  shape: PoseShape
  hair?: Hair
  paint: boolean
  /** Outline thickness in figure units. */
  line?: number
}

/** One person, painted or as a red-earth underdrawing. Use inside an svg. */
export function FigureArt({ shape, hair, paint, line = 1.25 }: FigureArtProps) {
  const g = poseShape(shape)
  const bun = (hair ?? g.hair) === 'bun'
  const head = `translate(${g.head[0]},${g.head[1]}) rotate(${g.turn})`
  const body = g.nearLeg + g.torso + g.neck + g.nearShorts

  if (!paint) {
    const edge = { fill: C.sin, stroke: C.sin, strokeWidth: line * 2, strokeLinejoin: 'round' as const }
    return (
      <g>
        {g.block && <Fill d={g.block} fill={C.plasterHi} stroke={C.sin} strokeWidth={line} />}
        <Fill d={g.farSkin} {...edge} />
        <Fill d={g.farSkin} fill={C.plasterHi} />
        <Fill d={body} {...edge} />
        <Fill d={HEAD.face + (bun ? HEAD.bun : '')} transform={head} {...edge} />
        <Fill d={body} fill={C.plasterHi} />
        <Line d={g.hem + g.belt} stroke={C.sin} strokeWidth={line * 0.8} />
        {g.band && <Line d={g.band} stroke={C.sin} strokeWidth={1.8} />}
        <Fill d={g.nearArm} {...edge} />
        <Fill d={g.nearArm} fill={C.plasterHi} />
        <circle cx={g.shoulder[0]} cy={g.shoulder[1]} r={4.9} fill={C.plasterHi} />
        <g transform={head}>
          <Fill d={HEAD.face} fill={C.plasterHi} />
          {bun && <Fill d={HEAD.bun} fill={C.plasterHi} />}
          <Line d={HEAD.hair} stroke={C.sin} strokeWidth={line * 0.8} />
          <Face colour={C.sin} />
        </g>
        {g.weights.map(([x, y]) => (
          <path key={x} d={WEIGHT} transform={`translate(${x},${y})`} fill={C.plasterHi} stroke={C.sin} strokeWidth={line} strokeLinejoin="round" />
        ))}
      </g>
    )
  }

  const halo = { fill: C.plasterHi, stroke: C.plasterHi, strokeWidth: 2.6, strokeLinejoin: 'round' as const }
  return (
    <g>
      {g.block && <Fill d={g.block} fill={C.ochreD} stroke={C.plasterHi} strokeWidth={1.6} />}
      <Fill d={g.farSkin + g.nearArm + g.farShorts + body} {...halo} />
      <Fill d={HEAD.face + HEAD.hair + (bun ? HEAD.bun : '')} transform={head} {...halo} />
      <Fill d={g.farSkin} fill={C.skinD} />
      <Fill d={g.farShorts} fill={C.ochreD} />
      <Fill d={g.nearLeg + g.neck} fill={C.skin} />
      <Fill d={g.torso} fill={C.plasterHi} />
      <Line d={g.stripes} stroke={C.sea} strokeWidth={1.5} />
      <Fill d={g.nearShorts} fill={C.ochre} />
      <Line d={g.hem} stroke={C.sin} strokeWidth={1.6} />
      <Line d={g.belt} stroke={C.sin} strokeWidth={1.8} />
      {g.band && <Line d={g.band} stroke={C.ochre} strokeWidth={1.8} />}
      <Fill d={g.nearArm} fill={C.plasterHi} stroke={C.plasterHi} strokeWidth={1.6} />
      <Fill d={g.nearArm} fill={C.skin} />
      <g transform={head}>
        <Fill d={HEAD.face} fill={C.skin} />
        {bun && <Fill d={HEAD.bun} fill={C.hair} />}
        <Fill d={HEAD.hair} fill={C.hair} />
        <Line d={HEAD.shine} stroke={C.seaL} strokeWidth={0.8} />
        <Face colour={C.hair} />
      </g>
      {g.weights.map(([x, y]) => (
        <path key={x} d={WEIGHT} transform={`translate(${x},${y})`} fill={C.hair} stroke={C.plasterHi} strokeWidth={1.2} strokeLinejoin="round" />
      ))}
    </g>
  )
}
