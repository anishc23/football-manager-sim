import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import PageHeader from '../components/PageHeader'
import ClubCrest from '../components/ClubCrest'
import { clubsApi, standingsApi } from '../api/clubs'
import { fixturesApi } from '../api/fixtures'
import { useSession } from '../hooks/useSession'
import type { Fixture } from '../api/types'

type Result = 'W' | 'D' | 'L'

/** Each club's last-5 results (oldest→newest), computed from played fixtures. */
function buildFormGuide(fixtures: Fixture[], clubIds: Set<number>): Map<number, Result[]> {
  const byClub = new Map<number, Result[]>()
  const append = (id: number, r: Result) => {
    const list = byClub.get(id) ?? []
    list.push(r)
    byClub.set(id, list)
  }
  const played = fixtures
    .filter((f) => f.played && clubIds.has(f.home.club_id) && clubIds.has(f.away.club_id))
    .sort((a, b) => (a.match_date ?? '').localeCompare(b.match_date ?? '') || a.id - b.id)

  for (const f of played) {
    if (f.home.score == null || f.away.score == null) continue
    const homeRes: Result = f.home.score > f.away.score ? 'W' : f.home.score === f.away.score ? 'D' : 'L'
    const awayRes: Result = homeRes === 'W' ? 'L' : homeRes === 'L' ? 'W' : 'D'
    append(f.home.club_id, homeRes)
    append(f.away.club_id, awayRes)
  }
  for (const [id, results] of byClub) byClub.set(id, results.slice(-5))
  return byClub
}

export default function League() {
  const { data: session } = useSession()
  const clubId = session?.club_id ?? 0
  const { data: club } = useQuery({ queryKey: ['club', clubId], queryFn: () => clubsApi.get(clubId), enabled: !!clubId })
  const { data } = useQuery({
    queryKey: ['standings', club?.league],
    queryFn: () => standingsApi.get(club!.league),
    enabled: !!club,
  })
  const { data: playedFixtures } = useQuery({
    queryKey: ['fixtures', 'played-all'],
    queryFn: () => fixturesApi.list({ played: true }),
  })

  const formGuide = useMemo(() => {
    if (!data || !playedFixtures) return new Map<number, Result[]>()
    const clubIds = new Set(data.table.map((r) => r.club_id))
    return buildFormGuide(playedFixtures, clubIds)
  }, [data, playedFixtures])

  return (
    <>
      <PageHeader title={data?.league ?? 'League'} />
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th><th>Club</th><th>P</th><th>W</th><th>D</th><th>L</th>
                <th>GF</th><th>GA</th><th>GD</th><th>Pts</th><th>Form</th>
              </tr>
            </thead>
            <tbody>
              {data?.table.map((row) => (
                <tr key={row.club_id} className={`table-row-hover ${row.club_id === clubId ? 'row-highlight' : ''}`}>
                  <td className="mono">{row.position}</td>
                  <td style={{ fontWeight: 600 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <ClubCrest name={row.club_name ?? ''} size={22} />
                      {row.club_name}
                    </span>
                  </td>
                  <td>{row.played}</td>
                  <td>{row.won}</td>
                  <td>{row.drawn}</td>
                  <td>{row.lost}</td>
                  <td>{row.goals_for}</td>
                  <td>{row.goals_against}</td>
                  <td className="mono">{row.goal_difference > 0 ? '+' : ''}{row.goal_difference}</td>
                  <td className="text-accent mono" style={{ fontWeight: 700 }}>{row.points}</td>
                  <td>
                    <span style={{ display: 'inline-flex', gap: 3 }}>
                      {(formGuide.get(row.club_id) ?? []).map((r, i) => (
                        <span
                          key={i}
                          title={r}
                          style={{
                            width: 16, height: 16, borderRadius: 4, display: 'inline-flex', alignItems: 'center',
                            justifyContent: 'center', fontSize: '0.6rem', fontWeight: 800, fontFamily: 'var(--font-mono)',
                            color: r === 'W' ? '#04231a' : r === 'D' ? '#2a2200' : '#fff',
                            background: r === 'W' ? 'var(--win)' : r === 'D' ? 'var(--draw)' : 'var(--loss)',
                          }}
                        >
                          {r}
                        </span>
                      ))}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-faint" style={{ fontSize: '0.82rem', marginTop: 14 }}>Teams are sorted by pre-season rating until matches begin.</p>
    </>
  )
}
