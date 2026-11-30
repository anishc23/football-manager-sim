import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import PageHeader from '../components/PageHeader'
import { matchesApi } from '../api/matches'
import { fixturesApi } from '../api/fixtures'
import type { PlayerSummary } from '../api/types'

function groupOf(pos: string) {
  if (pos === 'GK') return 'GK'
  if (['RB', 'CB', 'LB'].includes(pos)) return 'DEF'
  if (['CDM', 'CM', 'CAM'].includes(pos)) return 'MID'
  return 'ATT'
}

const FORMATIONS = ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '4-5-1']
const GROUP_LABELS: Record<string, string> = { GK: 'Goalkeepers', DEF: 'Defenders', MID: 'Midfielders', ATT: 'Attackers' }

export default function Lineup() {
  const { fixtureId } = useParams()
  const navigate = useNavigate()
  const id = Number(fixtureId)

  const { data: fixture } = useQuery({ queryKey: ['fixture', id], queryFn: () => fixturesApi.get(id), enabled: !!id })
  const { data: lineupData } = useQuery({ queryKey: ['lineup', id], queryFn: () => matchesApi.getLineup(id), enabled: !!id })

  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [formation, setFormation] = useState('4-3-3')
  const [initialized, setInitialized] = useState(false)

  const allPlayers: PlayerSummary[] = useMemo(
    () => (lineupData ? Object.values(lineupData.players_by_position).flat() : []),
    [lineupData],
  )

  useEffect(() => {
    if (!lineupData || initialized) return
    setFormation(lineupData.formation || '4-3-3')

    if (lineupData.starting_xi_ids.length === 11) {
      setSelected(new Set(lineupData.starting_xi_ids))
    } else {
      // Auto-select the best available player per required slot, then top up by overall.
      const desired = ['GK', 'RB', 'CB', 'CB', 'LB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST']
      const used = new Set<number>()
      desired.forEach((pos) => {
        const candidate = allPlayers
          .filter((p) => !used.has(p.id) && p.position === pos)
          .sort((a, b) => (b.overall ?? 0) - (a.overall ?? 0))[0]
        if (candidate) used.add(candidate.id)
      })
      if (used.size < 11) {
        allPlayers
          .filter((p) => !used.has(p.id))
          .sort((a, b) => (b.overall ?? 0) - (a.overall ?? 0))
          .slice(0, 11 - used.size)
          .forEach((p) => used.add(p.id))
      }
      setSelected(used)
    }
    setInitialized(true)
  }, [lineupData, initialized, allPlayers])

  function toggle(player: PlayerSummary) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(player.id)) {
        next.delete(player.id)
        return next
      }
      if (player.position === 'GK') {
        const existingGK = allPlayers.find((p) => next.has(p.id) && p.position === 'GK')
        if (existingGK) next.delete(existingGK.id)
      }
      if (next.size >= 11) {
        alert('Starting XI is full! Remove a player first.')
        return next
      }
      next.add(player.id)
      return next
    })
  }

  const selectedPlayers = allPlayers.filter((p) => selected.has(p.id))
  const hasGK = selectedPlayers.some((p) => p.position === 'GK')
  const defCount = selectedPlayers.filter((p) => ['RB', 'CB', 'LB'].includes(p.position)).length
  const midCount = selectedPlayers.filter((p) => ['CDM', 'CM', 'CAM'].includes(p.position)).length
  const attCount = selectedPlayers.filter((p) => ['LW', 'RW', 'ST'].includes(p.position)).length

  const warnings: string[] = []
  if (!hasGK) warnings.push('⚠️ Missing GK')
  if (defCount < 3) warnings.push('⚠️ Def < 3')
  if (midCount < 2) warnings.push('⚠️ Mid < 2')
  if (attCount < 1) warnings.push('⚠️ Att < 1')
  if (selected.size !== 11) warnings.push(`⚠️ XI = ${selected.size}/11`)
  const isValid = warnings.length === 0

  const pool: Record<string, PlayerSummary[]> = { GK: [], DEF: [], MID: [], ATT: [] }
  const sortedAll = [...allPlayers].sort((a, b) => (b.overall ?? 0) - (a.overall ?? 0))
  sortedAll.forEach((p) => {
    if (!selected.has(p.id)) pool[groupOf(p.position)].push(p)
  })

  async function handleConfirm() {
    if (!isValid) return
    await matchesApi.saveLineup(id, Array.from(selected), formation)
    navigate(`/match/${id}`)
  }

  if (!fixture || !lineupData) return null

  return (
    <>
      <PageHeader title="Team Selection" />
      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, color: 'var(--accent-color)' }}>{fixture.home.name} vs {fixture.away.name}</h2>
            <p style={{ margin: '5px 0 0 0', color: 'var(--text-muted)' }}>Select your Starting XI for the upcoming match.</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <label style={{ display: 'block', fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: 5 }}>Formation</label>
            <select value={formation} onChange={(e) => setFormation(e.target.value)}>
              {FORMATIONS.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 260 }}>
          <div className="card" style={{ borderTop: '4px solid var(--accent-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 }}>
              <h3 style={{ margin: 0 }}>Starting XI</h3>
              <span style={{ background: 'var(--bg-color)', padding: '4px 12px', borderRadius: 20, fontWeight: 'bold', border: '1px solid var(--border-color)' }}>
                {selected.size} / 11
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 400 }}>
              {selectedPlayers.sort((a, b) => (b.overall ?? 0) - (a.overall ?? 0)).map((p) => (
                <PlayerCard key={p.id} player={p} selected onClick={() => toggle(p)} />
              ))}
            </div>
          </div>
        </div>

        <div style={{ flex: 1.5, minWidth: 320 }}>
          <div className="card" style={{ borderTop: '4px solid var(--text-muted)' }}>
            <h3 style={{ marginBottom: 15 }}>Available Players</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {(['GK', 'DEF', 'MID', 'ATT'] as const).map((group) => (
                <div key={group}>
                  <h4 style={{ color: 'var(--text-muted)', textTransform: 'uppercase', fontSize: '0.8rem', letterSpacing: 1, marginBottom: 10, borderBottom: '1px solid var(--border-color)', paddingBottom: 5 }}>
                    {GROUP_LABELS[group]}
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
                    {pool[group].map((p) => <PlayerCard key={p.id} player={p} onClick={() => toggle(p)} />)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 20, position: 'sticky', bottom: 20, zIndex: 100 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ color: '#ff4444', fontWeight: 'bold', fontSize: '0.9rem' }}>{warnings.join(' | ')}</div>
          <button className="btn btn-primary" disabled={!isValid} onClick={handleConfirm}>
            Confirm Lineup & Kick Off
          </button>
        </div>
      </div>
    </>
  )
}

function PlayerCard({ player, selected, onClick }: { player: PlayerSummary; selected?: boolean; onClick: () => void }) {
  return (
    <div
      onClick={onClick}
      style={{
        background: 'var(--card-bg)', border: `1px solid ${selected ? 'var(--accent-color)' : 'var(--border-color)'}`,
        borderRadius: 6, padding: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: '0.7rem', fontWeight: 'bold', padding: '2px 6px', borderRadius: 3, background: 'var(--bg-color)', color: 'var(--text-muted)' }}>
          {player.position}
        </span>
        <span style={{ fontWeight: 500 }}>{player.name}</span>
      </div>
      <span style={{ fontWeight: 'bold', color: 'var(--accent-color)' }}>{player.overall}</span>
    </div>
  )
}
