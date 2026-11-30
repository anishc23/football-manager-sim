// Mirrors routes/serializers.py's output shapes.

export interface ClubSummary {
  id: number
  name: string
  league: string
  country: string
  transfer_budget: number | null
}

export interface Club extends ClubSummary {
  stadium: string | null
  stadium_capacity: number | null
  overall_rating: number | null
  prestige: number | null
  wage_budget: number | null
  board_ambition: string | null
  board_confidence: number | null
}

export interface PlayerAttributes {
  pace: number | null
  shooting: number | null
  passing: number | null
  dribbling: number | null
  defending: number | null
  physical: number | null
}

export interface PlayerSummary {
  id: number
  name: string
  position: string
  overall: number | null
  age: number | null
  nationality: string | null
  market_value?: number
  club_id?: number
  club_name?: string | null
  wage_per_week?: number | null
}

export interface Player extends PlayerSummary {
  attributes: PlayerAttributes
  potential: number | null
  morale: number | null
  wage_per_week: number | null
  contract_end_date: string | null
  release_clause: number | null
  club_id: number
  is_injured: boolean
  is_captain: boolean
}

export interface FixtureStats {
  possession: { home: number; away: number }
  shots: { home: number; away: number }
  shots_on_target: { home: number; away: number }
  xg: { home: number; away: number }
  corners: { home: number; away: number }
}

export interface FixtureSide {
  club_id: number
  name: string | null
  score: number | null
}

export interface Fixture {
  id: number
  season_id: number
  match_date: string | null
  played: boolean
  home: FixtureSide
  away: FixtureSide
  stats?: FixtureStats
}

export interface Standing {
  position: number | null
  club_id: number
  club_name: string | null
  played: number
  won: number
  drawn: number
  lost: number
  goals_for: number
  goals_against: number
  goal_difference: number
  points: number
}

export interface Tactics {
  club_id: number
  formation: string
  mentality: string
  pressing: string
  starting_xi_ids: number[]
  starting_xi?: PlayerSummary[]
}

export interface MatchEvent {
  minute: number
  type: string
  team: 'home' | 'away' | null
  player: string | null
  player_id: number | null
  description: string | null
  // Enriched fields from the Phase 1 match engine, present on most events:
  zone?: string
  x?: number
  y?: number
  possession_sequence_id?: number
  on_ball_team?: 'home' | 'away'
  severity?: 'minor' | 'moderate' | 'severe'
  player_off?: string
  player_on?: string
  forced?: boolean
  manual?: boolean
}

export interface Session {
  club_id: number | null
  club: ClubSummary | null
}

export interface InboxMessage {
  id: number
  subject: string
  message: string
  is_read: boolean
  date_sent: string | null
}
