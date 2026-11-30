import { useQuery } from '@tanstack/react-query'
import PageHeader from '../components/PageHeader'
import PositionBadge from '../components/PositionBadge'
import { clubsApi } from '../api/clubs'
import { useSession } from '../hooks/useSession'

function ovrClass(overall: number | null): string {
  if (overall == null) return 'ovr-low'
  if (overall >= 85) return 'ovr-elite'
  if (overall >= 78) return 'ovr-good'
  if (overall >= 70) return 'ovr-avg'
  return 'ovr-low'
}

export default function Squad() {
  const { data: session } = useSession()
  const clubId = session?.club_id ?? 0
  const { data } = useQuery({ queryKey: ['squad', clubId], queryFn: () => clubsApi.squad(clubId), enabled: !!clubId })

  return (
    <>
      <PageHeader title="First Team Squad" />
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Pos</th>
                <th>Player</th>
                <th>Nat</th>
                <th>Age</th>
                <th>OVR</th>
                <th>PAC</th><th>SHO</th><th>PAS</th><th>DRI</th><th>DEF</th><th>PHY</th>
                <th>Wage</th>
              </tr>
            </thead>
            <tbody>
              {data?.players.map((player) => (
                <tr key={player.id} className="table-row-hover">
                  <td><PositionBadge position={player.position} /></td>
                  <td style={{ fontWeight: 600 }}>
                    {player.name}
                    {player.is_captain && <span className="mono" title="Captain" style={{ color: 'var(--gold)' }}> (C)</span>}
                  </td>
                  <td className="text-muted">{player.nationality}</td>
                  <td>{player.age}</td>
                  <td><span className={`ovr ${ovrClass(player.overall)}`}>{player.overall}</span></td>
                  <td>{player.attributes.pace}</td>
                  <td>{player.attributes.shooting}</td>
                  <td>{player.attributes.passing}</td>
                  <td>{player.attributes.dribbling}</td>
                  <td>{player.attributes.defending}</td>
                  <td>{player.attributes.physical}</td>
                  <td className="text-muted mono">€{(player.wage_per_week ?? 0).toLocaleString()}/w</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
