import raw from './team_colors.json'

export interface KitColors {
  home: string
  away: string
}

export interface LeagueStyle {
  bg: string
  accent: string
  textColor: string
  logo: string
  logoBg: string
  logoColor: string
}

const data = raw as {
  team_colors: Record<string, KitColors>
  league_styles: Record<string, LeagueStyle>
  default_team_colors: KitColors
}

export function getKitColors(clubName: string): KitColors {
  return data.team_colors[clubName] ?? data.default_team_colors
}

export function getLeagueStyle(leagueName: string): LeagueStyle {
  return data.league_styles[leagueName] ?? data.league_styles['Premier League']
}
