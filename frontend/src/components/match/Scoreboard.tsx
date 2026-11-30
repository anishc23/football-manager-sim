import ClubCrest from '../ClubCrest'
import { getLeagueStyle } from '../../data/teamColors'

export default function Scoreboard({
  league, homeName, awayName, homeScore, awayScore, minute, finished,
}: {
  league: string
  homeName: string
  awayName: string
  homeScore: number
  awayScore: number
  minute: number
  finished: boolean
}) {
  const style = getLeagueStyle(league)
  return (
    <div style={{ borderRadius: 8, overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.5)', marginBottom: 16 }}>
      <div style={{ background: style.accent, color: style.logoColor, padding: '3px 12px', fontSize: '0.65rem', fontWeight: 900, letterSpacing: 2, textAlign: 'center', textTransform: 'uppercase' }}>
        {league}
      </div>
      <div style={{ background: style.bg, color: style.textColor, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, padding: '10px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, justifyContent: 'flex-end', minWidth: 0 }}>
          <span style={{ fontWeight: 900, textTransform: 'uppercase', letterSpacing: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{homeName}</span>
          <ClubCrest name={homeName} size={30} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 16px', borderRadius: 4, background: 'rgba(0,0,0,0.3)', fontFamily: 'var(--font-mono)' }}>
          <span style={{ fontSize: '1.9rem', fontWeight: 900, minWidth: 24, textAlign: 'center' }}>{homeScore}</span>
          <span style={{ opacity: 0.7 }}>-</span>
          <span style={{ fontSize: '1.9rem', fontWeight: 900, minWidth: 24, textAlign: 'center' }}>{awayScore}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, justifyContent: 'flex-start', minWidth: 0 }}>
          <ClubCrest name={awayName} size={30} />
          <span style={{ fontWeight: 900, textTransform: 'uppercase', letterSpacing: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{awayName}</span>
        </div>
      </div>
      <div style={{ background: 'rgba(0,0,0,0.25)', color: style.textColor, textAlign: 'center', padding: '3px', fontSize: '0.85rem', fontWeight: 700, letterSpacing: 1, fontFamily: 'var(--font-mono)' }}>
        {finished ? 'FULL TIME' : `${Math.min(Math.floor(minute), 90)}'`}
      </div>
    </div>
  )
}
