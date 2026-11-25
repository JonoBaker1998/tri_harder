import { HashRouter, NavLink, Route, Routes } from 'react-router-dom'
import { DataProvider, useData } from './data'
import Unlock from './components/Unlock'
import Today from './pages/Today'
import { Activities, ActivityDetail } from './pages/Activities'
import Races from './pages/Races'
import Settings from './pages/Settings'
import PlanPage from './pages/Plan'
import Analysis from './pages/Analysis'
import Routes_ from './pages/Routes'
import { Empty } from './components/bits'

const NAV: [string, string][] = [
  ['/', 'Today'], ['/plan', 'Plan'], ['/activities', 'Activities'], ['/analysis', 'Analysis'],
  ['/races', 'Races'], ['/routes', 'Routes'], ['/settings', 'Settings'],
]

function Shell() {
  const { mode } = useData()
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand">tri<span>_harder</span></NavLink>
          <nav className="nav">{NAV.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'}>{label}</NavLink>)}</nav>
          <span className="mode-badge">{mode === 'local' ? 'local' : 'read-only'}</span>
        </div>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/plan" element={<PlanPage />} />
          <Route path="/activities" element={<Activities />} />
          <Route path="/activities/:id" element={<ActivityDetail />} />
          <Route path="/analysis" element={<Analysis />} />
          <Route path="/races" element={<Races />} />
          <Route path="/routes" element={<Routes_ />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Empty>Coming soon.</Empty>} />
        </Routes>
      </main>
    </>
  )
}

export default function App() {
  return (
    <HashRouter>
      <DataProvider locked={(p) => <Unlock {...p} />}>
        <Shell />
      </DataProvider>
    </HashRouter>
  )
}
