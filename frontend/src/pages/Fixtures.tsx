import { Fragment, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import PageHeader from '../components/PageHeader'
import ClubCrest from '../components/ClubCrest'
import StatComparison from '../components/StatComparison'
import { fixturesApi } from '../api/fixtures'
import { useSession } from '../hooks/useSession'

function formatDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-US', { day: '2-digit', month: 'short' })
}

export default function Fixtures() {
  const { data: session } = useSession()
  const clubId = session?.club_id ?? 0
  const { data } = useQuery({ queryKey: ['fixtures', clubId, 'all'], queryFn: () => fixturesApi.list({ clubId }), enabled: !!clubId })
  const [expandedId, setExpandedId] = useState<number | null>(null)

  const firstUpcomingId = data?.find((f) => !f.played)?.id

  return (
    <>
      <PageHeader title="Season Fixtures" />
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Home</th><th style={{ textAlign: 'center' }}>Score</th><th>Away</th><th>Result</th></tr>
            </thead>
            <tbody>
              {data?.length ? data.map((fixture) => {
                const isHome = fixture.home.club_id === clubId
                const isAway = fixture.away.club_id === clubId
                let resultPill = <span className="pill pill-upcoming">Upcoming</span>
                if (fixture.played && fixture.home.score != null && fixture.away.score != null) {
                  const homeWin = fixture.home.score > fixture.away.score
                  const awayWin = fixture.away.score > fixture.home.score
                  if ((homeWin && isHome) || (awayWin && isAway)) resultPill = <span className="pill pill-w">W</span>
                  else if (fixture.home.score === fixture.away.score) resultPill = <span className="pill pill-d">D</span>
                  else resultPill = <span className="pill pill-l">L</span>
                }
                const canExpand = fixture.played && !!fixture.stats
                const isExpanded = expandedId === fixture.id
                return (
                  <Fragment key={fixture.id}>
                    <tr
                      className={`table-row-hover ${fixture.id === firstUpcomingId ? 'row-highlight' : ''}`}
                      style={canExpand ? { cursor: 'pointer' } : undefined}
                      onClick={canExpand ? () => setExpandedId(isExpanded ? null : fixture.id) : undefined}
                    >
                      <td className="text-muted mono">{formatDate(fixture.match_date)}</td>
                      <td style={isHome ? { fontWeight: 700, color: 'var(--accent-color)' } : undefined}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <ClubCrest name={fixture.home.name ?? ''} size={20} />
                          {fixture.home.name}
                        </span>
                      </td>
                      <td className="mono" style={{ fontWeight: 700, textAlign: 'center' }}>
                        {fixture.played ? `${fixture.home.score} – ${fixture.away.score}` : <span className="text-faint">v</span>}
                      </td>
                      <td style={isAway ? { fontWeight: 700, color: 'var(--accent-color)' } : undefined}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <ClubCrest name={fixture.away.name ?? ''} size={20} />
                          {fixture.away.name}
                        </span>
                      </td>
                      <td>
                        {resultPill}
                        {canExpand && <span className="text-faint" style={{ marginLeft: 8, fontSize: '0.7rem' }}>{isExpanded ? '▲' : '▼'}</span>}
                      </td>
                    </tr>
                    {isExpanded && fixture.stats && (
                      <tr>
                        <td colSpan={5} style={{ background: 'var(--bg-elevated)' }}>
                          <div style={{ maxWidth: 520, margin: '8px auto', padding: '4px 8px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 10 }}>
                              <span style={{ fontWeight: 700 }}>{fixture.home.name}</span>
                              <span className="text-muted">Match Stats</span>
                              <span style={{ fontWeight: 700 }}>{fixture.away.name}</span>
                            </div>
                            <StatComparison stats={fixture.stats} />
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              }) : (
                <tr><td colSpan={5} className="text-muted" style={{ textAlign: 'center' }}>Loading fixtures…</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-faint" style={{ fontSize: '0.82rem', marginTop: 14 }}>Tap a played fixture to see its match stats.</p>
    </>
  )
}
