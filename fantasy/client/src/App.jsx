import { lazy, Suspense, useEffect } from 'react'
import { Routes, Route, useLocation, useNavigationType } from 'react-router-dom'
import Home from './pages/Home'
import { Loading } from './components/ui'

// Code-split the heavier routes so the landing page doesn't ship them in its initial bundle.
const Players = lazy(() => import('./pages/Players'))
const PlayerDetail = lazy(() => import('./pages/PlayerDetail'))
const Compare = lazy(() => import('./pages/Compare'))
const Teams = lazy(() => import('./pages/Teams'))
const Team = lazy(() => import('./pages/Team'))
const Model = lazy(() => import('./pages/Model'))
const NotFound = lazy(() => import('./pages/NotFound'))

// A newly opened page starts at the top; Back and in-page choices keep the scroll position.
function ScrollToTop() {
  const { pathname } = useLocation()
  const type = useNavigationType()
  useEffect(() => {
    if (type !== 'POP') window.scrollTo(0, 0)
    // Only a change of page scrolls, not the query-string updates within one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])
  return null
}

export default function App() {
  return (
    <Suspense fallback={<Loading fullscreen />}>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/players" element={<Players />} />
        <Route path="/players/:id" element={<PlayerDetail />} />
        <Route path="/compare" element={<Compare />} />
        <Route path="/teams" element={<Teams />} />
        <Route path="/teams/:abbr" element={<Team />} />
        <Route path="/about/xg" element={<Model />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}
