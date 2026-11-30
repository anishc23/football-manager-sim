import { api } from './client'
import type { Fixture, MatchEvent, PlayerSummary } from './types'

export interface LineupData {
  fixture_id: number
  club_id: number
  players_by_position: {
    GK: PlayerSummary[]
    DEF: PlayerSummary[]
    MID: PlayerSummary[]
    ATT: PlayerSummary[]
  }
  starting_xi_ids: number[]
  formation: string
}

export const matchesApi = {
  getLineup: (fixtureId: number) => api.get<LineupData>(`/fixtures/${fixtureId}/lineup`),
  saveLineup: (fixtureId: number, startingXiIds: number[], formation: string) =>
    api.post<{ status: string }>(`/fixtures/${fixtureId}/lineup`, { starting_xi_ids: startingXiIds, formation }),
  start: (fixtureId: number) => api.post<{ match_id: number; status: string }>(`/fixtures/${fixtureId}/start`),
  live: (fixtureId: number) => api.get<{ match_id: number; events: MatchEvent[]; finished: boolean }>(`/fixtures/${fixtureId}/live`),
  substitution: (fixtureId: number, playerOffId: number, playerOnId: number, minute?: number) =>
    api.post<{ status: string }>(`/fixtures/${fixtureId}/substitution`, {
      player_off_id: playerOffId, player_on_id: playerOnId, minute,
    }),
  finish: (fixtureId: number) => api.post<{ fixture: Fixture }>(`/fixtures/${fixtureId}/finish`),
}
