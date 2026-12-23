import { QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import { Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useNavigationType } from 'react-router'
import { newQueryClient, useMe, type Left } from './api/queries'
import { LazyGallery, LoadingScreen, Wall } from './art'
import { Opening } from './components/Opening'
import { NotReady } from './components/Problem'
import { RecoveryGate } from './components/Recovery'
import { Shell } from './components/Shell'
import { useStepSync } from './lib/steps'
import { About } from './screens/About'
import { Forgot, LogIn, Reset, SignUp, Welcome } from './screens/Account'
import { FoodPhoto, TypeMeal } from './screens/AddFood'
import { Calendar } from './screens/Calendar'
import { CheckMeal } from './screens/CheckMeal'
import { CheckReps } from './screens/CheckReps'
import { NotFound } from './screens/NotFound'
import { Progress } from './screens/Progress'
import { Rewards } from './screens/Rewards'
import { Settings } from './screens/settings/Settings'
import { Ready, Setup, Start } from './screens/Setup'
import { AgreeToTerms, Terms } from './screens/Terms'
import { Today } from './screens/Today'
import './styles/app.css'

/** The sample account has no setup of its own: it can only look around. */
function SignedIn({ needsSetup }: { needsSetup?: boolean }) {
  const me = useMe()
  const client = useQueryClient()
  const { pathname } = useLocation()
  useStepSync()
  if (me.data === undefined) return <Wall><NotReady of={[me]} /></Wall>
  const left = client.getQueryData<Left>(['left'])
  if (me.data === null && left) return left === 'deleted' ? <Navigate to="/login" replace state={{ gone: true }} /> : <Navigate to="/welcome" replace />
  if (!me.data) return <Navigate to={pathname === '/' ? '/welcome' : '/login'} replace state={{ from: pathname }} />
  if (needsSetup && me.data.has_profile) return <Navigate to="/ready" replace />
  if (!needsSetup && !me.data.has_profile && !me.data.is_demo) return <Navigate to="/setup" replace />
  return <Outlet />
}

/** Signing in ends here too: the guard sends the person on to the page they asked for. */
function SignedOut() {
  const me = useMe()
  const { state } = useLocation()
  // A slow or failed check must not hide the page: logging in tells us the same.
  if (me.isPending) return <Wall><NotReady of={[me]} /></Wall>
  return me.data ? <Navigate to={state?.from ?? '/'} replace /> : <Outlet />
}

function ScrollToTop() {
  const { pathname } = useLocation()
  const how = useNavigationType()
  useEffect(() => {
    if (how !== 'POP') window.scrollTo(0, 0)
  }, [pathname, how])
  return null
}

export function Pages() {
  return (
    <RecoveryGate>
      <ScrollToTop />
      <Routes>
        <Route element={<SignedOut />}>
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/start" element={<Start />} />
          <Route path="/start/terms" element={<AgreeToTerms />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="/login" element={<LogIn />} />
          <Route path="/forgot" element={<Forgot />} />
        </Route>
        <Route path="/reset" element={<Reset />} />
        <Route element={<SignedIn needsSetup />}>
          <Route path="/setup" element={<Setup />} />
        </Route>
        <Route element={<SignedIn />}>
          <Route path="/ready" element={<Ready />} />
          <Route element={<Shell />}>
            <Route path="/" element={<Today />} />
            <Route path="/calendar" element={<Calendar />} />
            <Route path="/progress" element={<Progress />} />
            <Route path="/settings/:section?" element={<Settings />} />
          </Route>
          <Route element={<Shell flow />}>
            <Route path="/photo" element={<FoodPhoto />} />
            <Route path="/type" element={<TypeMeal />} />
            <Route path="/check" element={<CheckMeal />} />
            <Route path="/check-exercise" element={<CheckReps />} />
            <Route path="/rewards" element={<Rewards />} />
          </Route>
        </Route>
        <Route path="/terms" element={<Terms />} />
        <Route path="/about" element={<About />} />
        {import.meta.env.DEV && <Route path="/gallery" element={<Suspense fallback={<LoadingScreen />}><LazyGallery /></Suspense>} />}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </RecoveryGate>
  )
}

export default function App() {
  const [client] = useState(newQueryClient)
  return (
    <QueryClientProvider client={client}>
      <Opening>
        <BrowserRouter>
          <Pages />
        </BrowserRouter>
      </Opening>
    </QueryClientProvider>
  )
}
