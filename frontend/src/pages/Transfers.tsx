import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import PageHeader from '../components/PageHeader'
import { clubsApi } from '../api/clubs'
import { transfersApi } from '../api/transfers'
import { useSession } from '../hooks/useSession'
import type { PlayerSummary } from '../api/types'

const POSITIONS = ['ST', 'LW', 'RW', 'CAM', 'CM', 'CDM', 'CB', 'LB', 'RB', 'GK']

export default function Transfers() {
  const { data: session } = useSession()
  const clubId = session?.club_id ?? 0
  const queryClient = useQueryClient()
  const { data: club } = useQuery({ queryKey: ['club', clubId], queryFn: () => clubsApi.get(clubId), enabled: !!clubId })

  const [query, setQuery] = useState('')
  const [position, setPosition] = useState('')
  const [results, setResults] = useState<PlayerSummary[] | null>(null)
  const [searched, setSearched] = useState(false)

  const [activePlayer, setActivePlayer] = useState<PlayerSummary | null>(null)
  const [bidAmount, setBidAmount] = useState(0)
  const [feedback, setFeedback] = useState<{ text: string; color: string } | null>(null)

  async function performSearch() {
    const data = await transfersApi.search({ q: query || undefined, position: position || undefined })
    setResults(data)
    setSearched(true)
  }

  function openBidModal(player: PlayerSummary) {
    setActivePlayer(player)
    setBidAmount(player.market_value ?? 0)
    setFeedback(null)
  }

  const bidMutation = useMutation({
    mutationFn: () => transfersApi.bid(activePlayer!.id, bidAmount),
  })

  async function submitBid() {
    if (!activePlayer) return
    const result = await bidMutation.mutateAsync()
    if (result.result === 'accepted') {
      setFeedback({ text: result.message, color: '#1fd6c2' })
      queryClient.invalidateQueries({ queryKey: ['club', clubId] })
      setTimeout(() => {
        setActivePlayer(null)
        performSearch()
      }, 2000)
    } else if (result.result === 'counter') {
      setFeedback({ text: result.message, color: '#ffd700' })
      setBidAmount(result.counter_amount ?? bidAmount)
    } else {
      setFeedback({ text: result.message, color: '#ff4444' })
    }
  }

  const maxBudget = club?.transfer_budget ?? 100_000_000

  return (
    <>
      <PageHeader title="Transfer Market" />
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div className="card" style={{ flex: 1, maxWidth: 300, minWidth: 260 }}>
          <h3>Player Search</h3>
          <input
            type="text" placeholder="Enter player name..." value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ width: '100%', marginBottom: 15, boxSizing: 'border-box' }}
          />
          <select value={position} onChange={(e) => setPosition(e.target.value)} style={{ width: '100%', marginBottom: 15 }}>
            <option value="">Any Position</option>
            {POSITIONS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <button className="btn btn-primary" style={{ width: '100%' }} onClick={performSearch}>Search Database</button>
        </div>

        <div className="card" style={{ flex: 2, minWidth: 320 }}>
          <h3>Search Results</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th><th>Pos</th><th>Age</th><th>OVR</th><th>Club</th><th>Est. Value</th><th>Action</th>
                </tr>
              </thead>
              <tbody>
                {!searched && (
                  <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Enter search criteria and hit search.</td></tr>
                )}
                {searched && results?.length === 0 && (
                  <tr><td colSpan={7} style={{ textAlign: 'center' }}>No players found.</td></tr>
                )}
                {results?.map((p) => (
                  <tr key={p.id} className="table-row-hover">
                    <td style={{ fontWeight: 'bold' }}>{p.name}</td>
                    <td className="text-accent">{p.position}</td>
                    <td>{p.age}</td>
                    <td>{p.overall}</td>
                    <td>{p.club_name}</td>
                    <td>€{(p.market_value ?? 0).toLocaleString()}</td>
                    <td><button className="btn" onClick={() => openBidModal(p)}>Bid</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {activePlayer && (
        <div style={{ display: 'flex', position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', zIndex: 100, justifyContent: 'center', alignItems: 'center' }}>
          <div className="card" style={{ width: 400, textAlign: 'center' }}>
            <h3>Bid for {activePlayer.name}</h3>
            <p style={{ color: 'var(--text-muted)' }}>Your Remaining Budget: <strong className="text-accent">€{maxBudget.toLocaleString()}</strong></p>
            <div style={{ fontSize: '1.5rem', margin: '20px 0' }}>€ {bidAmount.toLocaleString()}</div>
            <input
              type="range" min={1_000_000} max={Math.max(maxBudget, bidAmount)} step={1_000_000}
              value={bidAmount} onChange={(e) => setBidAmount(Number(e.target.value))}
              style={{ width: '100%', marginBottom: 20 }}
            />
            {feedback && <div style={{ marginBottom: 20, fontWeight: 'bold', color: feedback.color }}>{feedback.text}</div>}
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setActivePlayer(null)}>Cancel</button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={submitBid} disabled={bidMutation.isPending}>
                {bidMutation.isPending ? 'Processing...' : 'Submit Offer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
