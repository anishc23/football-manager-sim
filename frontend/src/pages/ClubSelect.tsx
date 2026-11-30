import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueries, useQuery } from '@tanstack/react-query'
import { clubsApi, standingsApi } from '../api/clubs'
import { useSelectClub, useSession } from '../hooks/useSession'

const LEAGUES = ['Premier League', 'La Liga', 'Serie A', 'Bundesliga', 'Ligue 1']

export default function ClubSelect() {
  const navigate = useNavigate()
  const { data: session } = useSession()
  const { data: clubs } = useQuery({ queryKey: ['clubs'], queryFn: () => clubsApi.list() })
  const standingsQueries = useQueries({
    queries: LEAGUES.map((league) => ({ queryKey: ['standings', league], queryFn: () => standingsApi.get(league) })),
  })
  const selectClub = useSelectClub()

  const [activeLeague, setActiveLeague] = useState(LEAGUES[0])
  const [pendingClubId, setPendingClubId] = useState<number | null>(null)

  const standingsByClub = useMemo(() => {
    const map = new Map<number, { position: number | null; points: number }>()
    standingsQueries.forEach((q) => {
      q.data?.table.forEach((row) => {
        map.set(row.club_id, { position: row.position, points: row.points })
      })
    })
    return map
  }, [standingsQueries])

  const clubsByLeague = useMemo(() => {
    const grouped: Record<string, typeof clubs> = {}
    clubs?.forEach((club) => {
      grouped[club.league] = grouped[club.league] ?? []
      grouped[club.league]!.push(club)
    })
    return grouped
  }, [clubs])

  async function handleStart() {
    if (pendingClubId == null) return
    await selectClub.mutateAsync(pendingClubId)
    navigate('/')
  }

  return (
    <div className="selection-container" style={{ maxWidth: 1200, margin: '0 auto', padding: '40px 20px' }}>
      <div style={{ textAlign: 'center', marginBottom: 40 }}>
        <h1 style={{ color: 'var(--accent-color)', fontSize: '3rem', textShadow: '0 0 20px rgba(31,214,194,0.4)', marginBottom: 10 }}>
          Select Your Club
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '1.2rem' }}>Choose your managerial destination for the 25/26 season</p>
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 30, borderBottom: '2px solid var(--border-color)', paddingBottom: 10, overflowX: 'auto' }}>
        {LEAGUES.map((league) => (
          <button
            key={league}
            className="btn"
            style={
              league === activeLeague
                ? { background: 'rgba(31,214,194,0.1)', color: 'var(--accent-color)', border: '1px solid var(--accent-color)' }
                : { background: 'transparent', color: 'var(--text-color)', border: '1px solid var(--border-color)' }
            }
            onClick={() => setActiveLeague(league)}
          >
            {league}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 20 }}>
        {(clubsByLeague[activeLeague] ?? []).map((club) => {
          const standing = standingsByClub.get(club.id)
          const isCurrent = session?.club_id === club.id
          const isSelected = pendingClubId === club.id
          return (
            <div
              key={club.id}
              className="card"
              style={{
                cursor: 'pointer',
                borderColor: isSelected || isCurrent ? 'var(--accent-color)' : undefined,
                background: isSelected ? 'rgba(31,214,194,0.05)' : undefined,
              }}
              onClick={() => setPendingClubId(club.id)}
            >
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', color: 'var(--accent-color)', marginBottom: 15, fontWeight: 'bold' }}>
                {club.name}
              </div>
              {isCurrent && (
                <div style={{ background: 'var(--accent-color)', color: '#000', fontSize: '0.8rem', padding: '2px 8px', borderRadius: 12, display: 'inline-block', marginBottom: 10, fontWeight: 'bold' }}>
                  Currently Managing
                </div>
              )}
              <div className="club-stat" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, fontSize: '0.9rem' }}>
                <span>League Position</span>
                <strong style={{ color: '#fff' }}>{standing?.position ?? '--'}</strong>
              </div>
              <div className="club-stat" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, fontSize: '0.9rem' }}>
                <span>Points</span>
                <strong style={{ color: '#ffd700' }}>{standing?.points ?? 0}</strong>
              </div>
              <div className="club-stat" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, fontSize: '0.9rem' }}>
                <span>Transfer Budget</span>
                <strong style={{ color: 'var(--accent-color)' }}>€{(club.transfer_budget ?? 0).toLocaleString()}</strong>
              </div>
            </div>
          )
        })}
      </div>

      {pendingClubId != null && (
        <button
          className="btn btn-primary"
          style={{ display: 'block', margin: '40px auto 0', padding: '15px 40px', fontSize: '1.3rem', textTransform: 'uppercase', letterSpacing: '1px' }}
          onClick={handleStart}
          disabled={selectClub.isPending}
        >
          Start Managing
        </button>
      )}
    </div>
  )
}
