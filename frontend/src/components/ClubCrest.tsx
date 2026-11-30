import { getKitColors } from '../data/teamColors'

// No external logo images (copyright) — every crest is generated deterministically
// from the club name + its primary kit colour, so the same club always renders
// the same badge. Reused across the dashboard, squad, league, fixtures, and the
// match viewer.

const INITIAL_OVERRIDES: Record<string, string> = {
  'Manchester United': 'MU',
  'Manchester City': 'MC',
  'Tottenham Hotspur': 'TOT',
  'Newcastle United': 'NEW',
  'West Ham United': 'WHU',
  'Brighton & Hove Albion': 'BHA',
  'Wolverhampton Wanderers': 'WOL',
  'Nottingham Forest': 'NFO',
  'Real Madrid': 'RMA',
  'Atletico Madrid': 'ATM',
  'Real Sociedad': 'RSO',
  'Real Betis': 'BET',
  'Rayo Vallecano': 'RAY',
  'Celta Vigo': 'CEL',
  'Real Valladolid': 'VAL',
  'AC Milan': 'MIL',
  'Inter': 'INT',
  'AS Roma': 'ROM',
  'Bayern Munich': 'FCB',
  'Borussia Dortmund': 'BVB',
  'RB Leipzig': 'RBL',
  'Bayer Leverkusen': 'B04',
  'Eintracht Frankfurt': 'SGE',
  'VfB Stuttgart': 'VFB',
  'Borussia Mönchengladbach': 'BMG',
  'Paris Saint-Germain': 'PSG',
  'AS Monaco': 'ASM',
  'Olympique de Marseille': 'OM',
  'Olympique Lyonnais': 'OL',
  'Stade Rennais': 'REN',
}

function initials(name: string): string {
  if (INITIAL_OVERRIDES[name]) return INITIAL_OVERRIDES[name]
  const words = name.replace(/[&]/g, '').split(/\s+/).filter(Boolean)
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase()
  return words.slice(0, 3).map((w) => w[0]).join('').toUpperCase()
}

function isLight(hex: string): boolean {
  const h = hex.replace('#', '')
  if (h.length !== 6) return false
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return (r * 299 + g * 587 + b * 114) / 1000 > 150
}

export default function ClubCrest({ name, size = 28 }: { name: string; size?: number }) {
  const { home } = getKitColors(name)
  const text = initials(name)
  const stroke = isLight(home) ? '#00000055' : '#ffffff88'
  const fg = isLight(home) ? '#111' : '#fff'
  const fontSize = text.length >= 3 ? 26 : 32

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={`${name} crest`} style={{ flexShrink: 0 }}>
      <path
        d="M32 3 L58 11 L58 34 Q58 52 32 61 Q6 52 6 34 L6 11 Z"
        fill={home}
        stroke={stroke}
        strokeWidth={2}
      />
      <text
        x="32" y="35" textAnchor="middle" dominantBaseline="central"
        fontFamily="var(--font-display), sans-serif" fontWeight="800"
        fontSize={fontSize} fill={fg}
      >
        {text}
      </text>
    </svg>
  )
}
