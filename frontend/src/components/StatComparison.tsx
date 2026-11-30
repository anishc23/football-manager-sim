import type { FixtureStats } from '../api/types'

function StatBar({ label, home, away, suffix = '', decimals = 0 }: { label: string; home: number; away: number; suffix?: string; decimals?: number }) {
  const total = home + away || 1
  const homePct = (home / total) * 100
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: 4 }}>
        <span className="mono">{home.toFixed(decimals)}{suffix}</span>
        <span className="text-muted">{label}</span>
        <span className="mono">{away.toFixed(decimals)}{suffix}</span>
      </div>
      <div style={{ display: 'flex', height: 6, borderRadius: 3, overflow: 'hidden', background: 'var(--bg-color)' }}>
        <div style={{ width: `${homePct}%`, background: 'var(--accent-color)' }} />
        <div style={{ width: `${100 - homePct}%`, background: 'var(--border-strong)' }} />
      </div>
    </div>
  )
}

/** Home-vs-away comparison bars for a played fixture's stats. */
export default function StatComparison({ stats }: { stats: FixtureStats }) {
  return (
    <div>
      <StatBar label="Possession" home={stats.possession.home} away={stats.possession.away} suffix="%" />
      <StatBar label="Shots" home={stats.shots.home} away={stats.shots.away} />
      <StatBar label="Shots on Target" home={stats.shots_on_target.home} away={stats.shots_on_target.away} />
      <StatBar label="xG" home={stats.xg.home} away={stats.xg.away} decimals={2} />
      <StatBar label="Corners" home={stats.corners.home} away={stats.corners.away} />
    </div>
  )
}
