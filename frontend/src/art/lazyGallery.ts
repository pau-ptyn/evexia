import { lazy } from 'react'

/** Every component and state on one page. Needs a Suspense around it. */
export const LazyGallery = lazy(() => import('./Gallery'))
