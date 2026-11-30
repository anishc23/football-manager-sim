import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import PageHeader from '../components/PageHeader'
import ClubCrest from '../components/ClubCrest'
import { clubsApi, standingsApi } from '../api/clubs'
import { fixturesApi } from '../api/fixtures'
import { useNewGame, useSession, useSwitchClub } from '../hooks/useSession'

function boardConfidenceLabel(confidence: number | null): string {
  if (confidence == null) return 'Stable'
  if (confidence >= 80) return 'Delighted'
  if (confidence >= 65) return 'Pleased'
  if (confidence >= 40) return 'Stable'
  if (confidence >= 20) return 'Under Pressure'
  return 'Crisis'
}

function formatDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export default function Dashboard() {
  const navigate = useNavigate()
  const { data: session } = useSession()
  const clubId = session?.club_id ?? 0

  const { data: club } = useQuery({ queryKey: ['club', clubId], queryFn: () => clubsApi.get(clubId), enabled: !!clubId })
  const { data: standings } = useQuery({
    queryKey: ['standings', club?.league],
    queryFn: () => standingsApi.get(club!.league),
    enabled: !!club,
  })
  const { data: upcoming } = useQuery({
    queryKey: ['fixtures', clubId, 'upcoming'],
    queryFn: () => fixturesApi.list({ clubId, played: false }),
    enabled: !!clubId,
  })
  const { data: played } = useQuery({
    queryKey: ['fixtures', clubId, 'played'],
    queryFn: () => fixturesApi.list({ clubId, played: true }),
    enabled: !!clubId,
  })

  const switchClub = useSwitchClub()
  const newGame = useNewGame()

  if (!club) return null

  const nextFixture = upcoming?.[0]
  const leaguePosition = standings?.table.find((row) => row.club_id === clubId)?.position ?? '--'
  const recentForm = (played ?? [])
    .slice(-5)
    .map((fixture) => {
      const isHome = fixture.home.club_id === clubId
      const myScore = isHome ? fixture.home.score : fixture.away.score
      const oppScore = isHome ? fixture.away.score : fixture.home.score
      if (myScore == null || oppScore == null) return null
      if (myScore > oppScore) return 'W'
      if (myScore === oppScore) return 'D'
      return 'L'
    })
    .filter((r): r is 'W' | 'D' | 'L' => r != null)

  async function handleNewGame() {
    if (!confirm('Start completely fresh? This will reset ALL match results, transfers and standings. Are you sure?')) return
    await newGame.mutateAsync()
    navigate('/select-club')
  }

  async function handleSwitchClub() {
    await switchClub.mutateAsync()
    navigate('/select-club')
  }

  return (
    <>
      <PageHeader
        title={club.name}
        actions={
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn btn-gold" onClick={handleSwitchClub}>Switch Club</button>
            <button className="btn btn-danger" onClick={handleNewGame}>New Game</button>
          </div>
        }
      />
      <div className="stats-grid">
        <div className="stat-box">
          <div className="stat-label">Next Fixture</div>
          {nextFixture ? (
            <>
              <div className="stat-value" style={{ fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                <ClubCrest name={(nextFixture.home.club_id === clubId ? nextFixture.away.name : nextFixture.home.name) ?? ''} size={24} />
                {nextFixture.home.club_id === clubId ? nextFixture.away.name : nextFixture.home.name}
              </div>
              <div className="text-muted" style={{ fontSize: '0.82rem' }}>
                {nextFixture.home.club_id === clubId ? 'Home' : 'Away'} · {formatDate(nextFixture.match_date)}
              </div>
            </>
          ) : (
            <>
              <div className="stat-value">—</div>
              <div className="text-muted" style={{ fontSize: '0.82rem' }}>Season complete</div>
            </>
          )}
        </div>
        <div className="stat-box">
          <div className="stat-label">League Position</div>
          <div className="stat-value">{leaguePosition}</div>
          <div className="text-muted" style={{ fontSize: '0.82rem' }}>{club.league}</div>
        </div>
        <div className="stat-box">
          <div className="stat-label">Transfer Budget</div>
          <div className="stat-value">€{(club.transfer_budget ?? 0).toLocaleString()}</div>
        </div>
        <div className="stat-box">
          <div className="stat-label">Board Confidence</div>
          <div className="stat-value">{boardConfidenceLabel(club.board_confidence)}</div>
        </div>
      </div>

      <div className="card">
        <h3>Recent Form</h3>
        {recentForm.length > 0 ? (
          <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
            {recentForm.map((result, i) => (
              <span key={i} className={`pill pill-${result.toLowerCase()}`}>{result}</span>
            ))}
          </div>
        ) : (
          <p className="text-muted">No matches played yet.</p>
        )}

        {nextFixture ? (
          <>
            <p style={{ marginBottom: 18 }}>
              Next up:{' '}
              <strong>
                {nextFixture.home.club_id === clubId
                  ? `${club.name} vs ${nextFixture.away.name}`
                  : <>{nextFixture.home.name} vs {club.name} <span className="text-muted">(Away)</span></>}
              </strong>{' '}
              <span className="text-muted">· {formatDate(nextFixture.match_date)}</span>
            </p>
            <button className="btn btn-primary" onClick={() => navigate(`/match/${nextFixture.id}/lineup`)}>
              Play next match →
            </button>
          </>
        ) : (
          <>
            <p className="text-accent" style={{ fontWeight: 700, fontSize: '1.1rem' }}>Season complete!</p>
            <p className="text-muted">There are no upcoming matches scheduled.</p>
          </>
        )}
      </div>
    </>
  )
}
