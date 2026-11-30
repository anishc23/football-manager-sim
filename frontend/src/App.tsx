import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import { useSession } from './hooks/useSession'
import ClubSelect from './pages/ClubSelect'
import Dashboard from './pages/Dashboard'
import Squad from './pages/Squad'
import Tactics from './pages/Tactics'
import Transfers from './pages/Transfers'
import Fixtures from './pages/Fixtures'
import League from './pages/League'
import Finances from './pages/Finances'
import Inbox from './pages/Inbox'
import Lineup from './pages/Lineup'
import MatchDay from './pages/MatchDay'

function RequireClub({ children }: { children: ReactNode }) {
  const { data: session, isLoading } = useSession()
  if (isLoading) return null
  if (!session?.club_id) return <Navigate to="/select-club" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <Routes>
      <Route path="/select-club" element={<ClubSelect />} />
      <Route
        element={
          <RequireClub>
            <Layout />
          </RequireClub>
        }
      >
        <Route path="/" element={<Dashboard />} />
        <Route path="/squad" element={<Squad />} />
        <Route path="/tactics" element={<Tactics />} />
        <Route path="/transfers" element={<Transfers />} />
        <Route path="/fixtures" element={<Fixtures />} />
        <Route path="/league" element={<League />} />
        <Route path="/finances" element={<Finances />} />
        <Route path="/inbox" element={<Inbox />} />
        <Route path="/match/:fixtureId/lineup" element={<Lineup />} />
        <Route path="/match/:fixtureId" element={<MatchDay />} />
      </Route>
    </Routes>
  )
}
