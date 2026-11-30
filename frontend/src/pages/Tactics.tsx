import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import PageHeader from '../components/PageHeader'
import { clubsApi } from '../api/clubs'
import { tacticsApi } from '../api/tactics'
import { useSession } from '../hooks/useSession'
import type { PlayerSummary } from '../api/types'

interface SlotSpec {
  label: string
  x: number
  y: number
}

const FORMATIONS: Record<string, SlotSpec[]> = {
  '4-3-3': [
    { label: 'GK', x: 10, y: 50 },
    { label: 'LB', x: 25, y: 15 }, { label: 'CB', x: 25, y: 35 }, { label: 'CB', x: 25, y: 65 }, { label: 'RB', x: 25, y: 85 },
    { label: 'CM', x: 45, y: 30 }, { label: 'CM', x: 45, y: 50 }, { label: 'CM', x: 45, y: 70 },
    { label: 'LW', x: 65, y: 20 }, { label: 'ST', x: 75, y: 50 }, { label: 'RW', x: 65, y: 80 },
  ],
  '4-4-2': [
    { label: 'GK', x: 10, y: 50 },
    { label: 'LB', x: 25, y: 15 }, { label: 'CB', x: 25, y: 35 }, { label: 'CB', x: 25, y: 65 }, { label: 'RB', x: 25, y: 85 },
    { label: 'LM', x: 45, y: 15 }, { label: 'CM', x: 45, y: 35 }, { label: 'CM', x: 45, y: 65 }, { label: 'RM', x: 45, y: 85 },
    { label: 'ST', x: 70, y: 35 }, { label: 'ST', x: 70, y: 65 },
  ],
  '4-2-3-1': [
    { label: 'GK', x: 10, y: 50 },
    { label: 'LB', x: 25, y: 15 }, { label: 'CB', x: 25, y: 35 }, { label: 'CB', x: 25, y: 65 }, { label: 'RB', x: 25, y: 85 },
    { label: 'CDM', x: 40, y: 35 }, { label: 'CDM', x: 40, y: 65 },
    { label: 'CAM', x: 60, y: 50 }, { label: 'RM', x: 55, y: 20 }, { label: 'LM', x: 55, y: 80 },
    { label: 'ST', x: 75, y: 50 },
  ],
  '3-5-2': [
    { label: 'GK', x: 10, y: 50 },
    { label: 'CB', x: 25, y: 20 }, { label: 'CB', x: 25, y: 50 }, { label: 'CB', x: 25, y: 80 },
    { label: 'LM', x: 45, y: 15 }, { label: 'CM', x: 40, y: 35 }, { label: 'CM', x: 40, y: 50 }, { label: 'CM', x: 40, y: 65 }, { label: 'RM', x: 45, y: 85 },
    { label: 'ST', x: 70, y: 35 }, { label: 'ST', x: 70, y: 65 },
  ],
  '4-5-1': [
    { label: 'GK', x: 10, y: 50 },
    { label: 'LB', x: 25, y: 15 }, { label: 'CB', x: 25, y: 35 }, { label: 'CB', x: 25, y: 65 }, { label: 'RB', x: 25, y: 85 },
    { label: 'LM', x: 50, y: 15 }, { label: 'CM', x: 45, y: 35 }, { label: 'CM', x: 45, y: 50 }, { label: 'CM', x: 45, y: 65 }, { label: 'RM', x: 50, y: 85 },
    { label: 'ST', x: 75, y: 50 },
  ],
}

export default function Tactics() {
  const { data: session } = useSession()
  const clubId = session?.club_id ?? 0
  const queryClient = useQueryClient()

  const { data: squad } = useQuery({ queryKey: ['squad', clubId], queryFn: () => clubsApi.squad(clubId), enabled: !!clubId })
  const { data: tactics } = useQuery({ queryKey: ['tactics', clubId], queryFn: () => tacticsApi.get(clubId), enabled: !!clubId })

  const [formation, setFormation] = useState('4-3-3')
  const [mentality, setMentality] = useState('Balanced')
  const [pressing, setPressing] = useState(60)
  const [assignments, setAssignments] = useState<(number | null)[]>(Array(11).fill(null))
  const [initialized, setInitialized] = useState(false)

  useEffect(() => {
    if (tactics && !initialized) {
      setFormation(tactics.formation || '4-3-3')
      setMentality(tactics.mentality || 'Balanced')
      setPressing(Number(tactics.pressing) || 60)
      const slotCount = (FORMATIONS[tactics.formation || '4-3-3'] ?? FORMATIONS['4-3-3']).length
      const initial = Array(slotCount).fill(null) as (number | null)[]
      tactics.starting_xi_ids.slice(0, slotCount).forEach((id, i) => { initial[i] = id })
      setAssignments(initial)
      setInitialized(true)
    }
  }, [tactics, initialized])

  const players = squad?.players ?? []
  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players])
  const benchPlayers = useMemo(
    () => players.filter((p) => !assignments.includes(p.id)),
    [players, assignments],
  )

  const slots = FORMATIONS[formation] ?? FORMATIONS['4-3-3']

  function handleFormationChange(next: string) {
    setFormation(next)
    setAssignments(Array(FORMATIONS[next].length).fill(null))
  }

  function assignToSlot(slotIndex: number, playerId: number) {
    setAssignments((prev) => {
      const next = prev.map((id) => (id === playerId ? null : id))
      next[slotIndex] = playerId
      return next
    })
  }

  function clearSlot(slotIndex: number) {
    setAssignments((prev) => {
      const next = [...prev]
      next[slotIndex] = null
      return next
    })
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const startingXiIds = assignments.filter((id): id is number => id != null)
      return tacticsApi.save(clubId, { formation, mentality, pressing: String(pressing), starting_xi_ids: startingXiIds })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tactics', clubId] }),
  })

  function handleSave() {
    const filled = assignments.filter((id) => id != null).length
    if (filled !== slots.length) {
      alert(`Please assign a player to all ${slots.length} positions on the pitch before saving.`)
      return
    }
    saveMutation.mutate(undefined, {
      onSuccess: () => alert('Tactics & Starting XI Saved!'),
      onError: (err) => alert(`Error: ${(err as Error).message}`),
    })
  }

  function PlayerBadge({ player, draggable = true }: { player: PlayerSummary; draggable?: boolean }) {
    return (
      <div
        className="player-badge"
        draggable={draggable}
        onDragStart={(e) => e.dataTransfer.setData('text/plain', String(player.id))}
      >
        <span style={{ fontWeight: 'bold', width: 35, display: 'inline-block' }}>{player.position}</span>{' '}
        {player.name} <span className="text-accent" style={{ float: 'right' }}>{player.overall}</span>
      </div>
    )
  }

  return (
    <>
      <PageHeader title="Tactics Board" />
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div className="card" style={{ flex: 1, minWidth: 280 }}>
          <h3>Formation</h3>
          <select value={formation} onChange={(e) => handleFormationChange(e.target.value)} style={{ width: '100%', marginBottom: 20 }}>
            {Object.keys(FORMATIONS).map((f) => <option key={f} value={f}>{f}</option>)}
          </select>

          <h3>Mentality</h3>
          <select value={mentality} onChange={(e) => setMentality(e.target.value)} style={{ width: '100%', marginBottom: 20 }}>
            <option>Attacking</option>
            <option>Balanced</option>
            <option>Defensive</option>
          </select>

          <h3>Pressing Intensity</h3>
          <input
            type="range" min={1} max={100} value={pressing}
            onChange={(e) => setPressing(Number(e.target.value))}
            style={{ width: '100%', marginBottom: 20 }}
          />

          <h3>Available Players</h3>
          <div
            style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 400, overflowY: 'auto', padding: 10, background: 'var(--bg-color)', border: '1px solid var(--border-color)', minHeight: 200 }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const id = Number(e.dataTransfer.getData('text/plain'))
              setAssignments((prev) => prev.map((pid) => (pid === id ? null : pid)))
            }}
          >
            {benchPlayers.map((player) => <PlayerBadge key={player.id} player={player} />)}
          </div>

          <button className="btn btn-primary" style={{ width: '100%', marginTop: 20 }} onClick={handleSave} disabled={saveMutation.isPending}>
            Save Tactics & Starting XI
          </button>
        </div>

        <div className="card" style={{ flex: 2, minWidth: 320, position: 'relative', background: '#1e3f20', padding: 20, display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 600, overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: 10, left: 10, right: 10, bottom: 10, border: '2px solid rgba(255,255,255,0.3)' }} />
          <div style={{ position: 'absolute', top: 10, bottom: 10, left: '50%', borderLeft: '2px solid rgba(255,255,255,0.3)' }} />
          <div style={{ position: 'absolute', top: '50%', left: '50%', width: 120, height: 120, border: '2px solid rgba(255,255,255,0.3)', borderRadius: '50%', transform: 'translate(-50%,-50%)' }} />
          <div style={{ position: 'absolute', top: '50%', left: 10, width: 150, height: 250, border: '2px solid rgba(255,255,255,0.3)', transform: 'translateY(-50%)' }} />
          <div style={{ position: 'absolute', top: '50%', right: 10, width: 150, height: 250, border: '2px solid rgba(255,255,255,0.3)', transform: 'translateY(-50%)' }} />

          <div style={{ position: 'absolute', inset: 0, zIndex: 10 }}>
            {slots.map((slot, i) => {
              const assignedPlayer = assignments[i] != null ? playersById.get(assignments[i]!) : undefined
              return (
                <div
                  key={i}
                  className="pitch-slot"
                  style={{
                    position: 'absolute', left: `${slot.x}%`, top: `${slot.y}%`,
                    width: 60, height: 60, border: '2px dashed rgba(255,255,255,0.5)', borderRadius: '50%',
                    transform: 'translate(-50%,-50%)', display: 'flex', justifyContent: 'center', alignItems: 'center',
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    const id = Number(e.dataTransfer.getData('text/plain'))
                    assignToSlot(i, id)
                  }}
                >
                  {!assignedPlayer && (
                    <div style={{ position: 'absolute', color: 'rgba(255,255,255,0.4)', fontWeight: 'bold', zIndex: 1 }}>{slot.label}</div>
                  )}
                  {assignedPlayer && (
                    <div
                      className="player-badge"
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', String(assignedPlayer.id))}
                      onDoubleClick={() => clearSlot(i)}
                      title="Drag to bench, or double-click to remove"
                      style={{
                        position: 'relative', width: 80, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap', borderRadius: 20, fontSize: '0.8rem', padding: 5,
                        background: 'rgba(22,27,34,0.9)', border: '2px solid var(--accent-color)',
                        boxShadow: '0 0 10px rgba(31,214,194,0.4)', zIndex: 20,
                      }}
                    >
                      {assignedPlayer.name}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </>
  )
}
