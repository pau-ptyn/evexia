import type { ComponentPropsWithRef } from 'react'
import { SurfaceContext } from './hooks'
import { SEA, seaEdge, seaTile, WALL, wallTile } from './surfaceTiles'

export type SurfaceProps = ComponentPropsWithRef<'div'> & {
  /** Another number gives another cloth. */
  seed?: number
}

const linen = (seed: number) => ({ backgroundImage: wallTile(seed), backgroundSize: `${WALL.width}px ${WALL.height}px` })

/** Linen ground. Put a whole screen inside it. */
export function Wall({ seed = 3, className = '', style, children, ...rest }: SurfaceProps) {
  return (
    <SurfaceContext value="wall">
      <div {...rest} className={`art-wall ${className}`} style={{ ...linen(seed), ...style }}>
        {children}
      </div>
    </SurfaceContext>
  )
}

export type SeaProps = SurfaceProps & {
  /** 'navy' is the apron with light text. 'linen' keeps the ground of the wall, with dark text. */
  cloth?: 'navy' | 'linen'
}

/** Cloth sewn over the linen, with a stitched top edge. On navy, text, buttons and fields become light. Around a navigation it becomes the red hem. */
export function Sea({ seed = 41, cloth = 'navy', className = '', style, children, ...rest }: SeaProps) {
  if (cloth === 'linen') {
    return (
      <SurfaceContext value="wall">
        <div {...rest} className={`art-linen ${className}`} style={{ ...linen(seed), ...style }}>
          {children}
        </div>
      </SurfaceContext>
    )
  }
  return (
    <SurfaceContext value="sea">
      <div {...rest} className={`art-sea ${className}`} style={style}>
        <div aria-hidden="true" className="art-sea-edge" style={{ height: SEA.edge, backgroundImage: seaEdge(seed), backgroundSize: `${SEA.width}px ${SEA.edge}px` }} />
        <div aria-hidden="true" className="art-sea-body" style={{ top: SEA.edge - 1, backgroundImage: seaTile(seed), backgroundSize: `${SEA.width}px ${SEA.height}px` }} />
        {children}
      </div>
    </SurfaceContext>
  )
}
