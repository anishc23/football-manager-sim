import { api } from './client'
import type { Club, ClubSummary, Player, Standing } from './types'

export interface Finances {
  club: ClubSummary
  transfer_budget: number | null
  wage_budget: number | null
  weekly_wages: number
}

export const clubsApi = {
  list: (league?: string) => api.get<ClubSummary[]>(`/clubs${league ? `?league=${encodeURIComponent(league)}` : ''}`),
  get: (id: number) => api.get<Club>(`/clubs/${id}`),
  squad: (id: number) => api.get<{ club: ClubSummary; squad_size: number; players: Player[] }>(`/clubs/${id}/squad`),
  finances: (id: number) => api.get<Finances>(`/clubs/${id}/finances`),
}

export const standingsApi = {
  get: (league: string) => api.get<{ league: string; table: Standing[] }>(`/standings?league=${encodeURIComponent(league)}`),
}
