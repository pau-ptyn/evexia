import type { ComponentPropsWithRef } from 'react'
import { SurfaceContext } from './hooks'
import { SEA, seaEdge, seaTile, WALL, wallTile } from './surfaceTiles'

export type SurfaceProps = ComponentPropsWithRef<'div'> & {
  /** Another number gives another pattern of brush marks. */
  seed?: number
}

/** Plaster wall. Put a whole screen inside it. */
export function Wall({ seed = 3, className = '', style, children, ...rest }: SurfaceProps) {
  return (
    <SurfaceContext value="wall">
      <div {...rest} className={`art-wall ${className}`} style={{ backgroundImage: wallTile(seed), backgroundSize: `${WALL.width}px ${WALL.height}px`, ...style }}>
        {children}
      </div>
    </SurfaceContext>
  )
}

/** Painted sea band with an uneven top. Text, buttons and fields inside it become light. */
export function Sea({ seed = 41, className = '', style, children, ...rest }: SurfaceProps) {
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
