import { createContext, useContext, useId, useLayoutEffect, useRef, useState } from 'react'

/** An id that is safe inside url(#...) and different for every drawing on the page. */
export function useSvgId() {
  return `art${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
}

/** Real size of an element, so painted shapes are redrawn and never stretched. */
export function useSize<T extends Element>(width: number, height: number) {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ width, height })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const box = el instanceof HTMLElement ? { width: el.offsetWidth, height: el.offsetHeight } : el.getBoundingClientRect()
      const w = Math.round(box.width)
      const h = Math.round(box.height)
      if (w > 0 && h > 0) setSize((old) => (old.width === w && old.height === h ? old : { width: w, height: h }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const watcher = new ResizeObserver(measure)
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [])
  return [ref, size] as const
}

export type Surface = 'wall' | 'sea'
/** Sea sets this, so buttons and fields inside it choose light colours by themselves. */
export const SurfaceContext = createContext<Surface>('wall')
export const useSurface = (own?: Surface) => {
  const around = useContext(SurfaceContext)
  return own ?? around
}
