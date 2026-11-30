import type { MatchEvent } from '../../api/types'

function icon(type: string): string {
  switch (type) {
    case 'goal': return '⚽'
    case 'chance': return '💨'
    case 'yellow_card': return '🟨'
    case 'red_card': return '🟥'
    case 'injury': return '🚑'
    case 'substitution': return '🔄'
    default: return 'ℹ️'
  }
}

function text(event: MatchEvent): string {
  switch (event.type) {
    case 'goal': return `GOAL! ${event.player}! ${event.description ?? ''}`
    case 'chance': return `${event.player}: ${event.description ?? 'Close chance!'}`
    case 'yellow_card': return `Yellow card — ${event.player}`
    case 'red_card': return `RED CARD — ${event.player}`
    case 'injury': return `${event.player} goes down injured${event.severity ? ` (${event.severity})` : ''}`
    case 'substitution': return `SUB: ${event.player_off} off, ${event.player_on} on`
    default: return event.description ?? ''
  }
}

export default function EventFeed({ events, minute }: { events: MatchEvent[]; minute: number }) {
  const visible = events.filter((e) => e.minute <= minute).slice().reverse()

  return (
    <div className="card" style={{ flex: 1, minWidth: 260, maxHeight: 560, overflowY: 'auto' }}>
      <h3 style={{ marginTop: 0 }}>Match Events</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {visible.length === 0 && <p className="text-muted" style={{ fontStyle: 'italic' }}>Awaiting kickoff…</p>}
        {visible.map((event, i) => (
          <div
            key={`${event.minute}-${event.type}-${i}`}
            style={{
              background: event.type === 'goal' ? 'rgba(31,214,194,0.1)' : 'rgba(255,255,255,0.05)',
              padding: 10, borderRadius: 4,
              borderLeft: `3px solid ${event.type === 'goal' ? 'var(--accent-color)' : event.type === 'yellow_card' ? 'var(--draw)' : event.type === 'injury' ? 'var(--loss)' : 'var(--border-color)'}`,
            }}
          >
            <span className="mono" style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{event.minute}'</span>{' '}
            {icon(event.type)} {text(event)}
          </div>
        ))}
      </div>
    </div>
  )
}
