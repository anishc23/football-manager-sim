import { useQuery } from '@tanstack/react-query'
import PageHeader from '../components/PageHeader'
import { clubsApi } from '../api/clubs'
import { useSession } from '../hooks/useSession'

function confidenceColor(confidence: number): string {
  if (confidence >= 65) return 'var(--accent-color)'
  if (confidence >= 40) return '#ffd700'
  return '#ff4444'
}

export default function Finances() {
  const { data: session } = useSession()
  const clubId = session?.club_id ?? 0
  const { data: club } = useQuery({ queryKey: ['club', clubId], queryFn: () => clubsApi.get(clubId), enabled: !!clubId })
  const { data: finances } = useQuery({ queryKey: ['finances', clubId], queryFn: () => clubsApi.finances(clubId), enabled: !!clubId })

  if (!club || !finances) return null

  const wageBudget = club.wage_budget ?? 0
  const pct = wageBudget > 0 ? (finances.weekly_wages / wageBudget) * 100 : 100
  const barColor = pct > 90 ? '#ff4444' : pct > 75 ? '#ffd700' : 'var(--accent-color)'
  const confidence = club.board_confidence ?? 50

  return (
    <>
      <PageHeader title="Club Finances & Board" />
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div className="card" style={{ flex: 2, minWidth: 320 }}>
          <h3>Financial Summary</h3>
          <div className="stats-grid">
            <div className="stat-box" style={{ borderLeft: '4px solid var(--accent-color)' }}>
              <div className="stat-label">Transfer Budget Remaining</div>
              <div className="stat-value" style={{ fontSize: '2rem' }}>€{(club.transfer_budget ?? 0).toLocaleString()}</div>
            </div>
            <div className="stat-box" style={{ borderLeft: '4px solid #ffd700' }}>
              <div className="stat-label">Current Weekly Wage Bill</div>
              <div className="stat-value" style={{ fontSize: '2rem', color: '#ffd700' }}>
                €{finances.weekly_wages.toLocaleString()} <span style={{ fontSize: '1rem' }}>/ week</span>
              </div>
            </div>
            <div className="stat-box" style={{ borderLeft: '4px solid #ff4444' }}>
              <div className="stat-label">Available Wage Budget</div>
              <div className="stat-value" style={{ fontSize: '2rem', color: '#ff4444' }}>
                €{wageBudget.toLocaleString()} <span style={{ fontSize: '1rem' }}>/ week</span>
              </div>
            </div>
          </div>

          <h3 style={{ marginTop: 30 }}>Wage Budget Analyzer</h3>
          <div style={{ width: '100%', background: 'var(--bg-color)', height: 20, borderRadius: 10, border: '1px solid var(--border-color)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${Math.min(100, pct)}%`, background: barColor, transition: 'width 1s' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 5, fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            <span>€0</span>
            <span>{pct.toFixed(1)}% Utilized</span>
            <span>€{wageBudget.toLocaleString()} (Max)</span>
          </div>
        </div>

        <div style={{ flex: 1, minWidth: 280, display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="card">
            <h3>Board Confidence</h3>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '3rem', color: confidenceColor(confidence), fontWeight: 'bold', margin: '10px 0' }}>{confidence}</div>
              <div style={{ width: '100%', background: '#000', height: 8, borderRadius: 4, marginBottom: 10 }}>
                <div style={{ width: `${confidence}%`, height: '100%', background: confidenceColor(confidence), borderRadius: 4 }} />
              </div>
              <p style={{ color: 'var(--text-muted)' }}>
                {confidence >= 65 ? 'The board is pleased with your management so far.'
                  : confidence >= 40 ? 'The board views your position as stable.'
                  : 'The board has serious concerns about recent performances.'}
              </p>
            </div>
          </div>

          <div className="card" style={{ flexGrow: 1 }}>
            <h3>Board Notes</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ background: 'rgba(255,255,255,0.05)', padding: 15, borderRadius: 6, borderLeft: '3px solid var(--accent-color)' }}>
                <div style={{ fontWeight: 'bold', marginBottom: 5 }}>Season Ambition</div>
                <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                  The board expects you to challenge for the {club.board_ambition ?? 'mid-table'}.
                </div>
              </div>
              <div style={{ background: 'rgba(255,255,255,0.05)', padding: 15, borderRadius: 6, borderLeft: '3px solid var(--text-muted)' }}>
                <div style={{ fontWeight: 'bold', marginBottom: 5 }}>Transfer Window</div>
                <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                  You have €{(club.transfer_budget ?? 0).toLocaleString()} to strengthen the squad. Spend wisely.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
