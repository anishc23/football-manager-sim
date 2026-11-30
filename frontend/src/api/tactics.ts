import { api } from './client'
import type { Tactics } from './types'

export interface SaveTacticsPayload {
  formation?: string
  mentality?: string
  pressing?: string | number
  starting_xi_ids: number[]
}

export const tacticsApi = {
  get: (clubId: number) => api.get<Tactics>(`/clubs/${clubId}/tactics`),
  save: (clubId: number, payload: SaveTacticsPayload) => api.put<Tactics>(`/clubs/${clubId}/tactics`, payload),
}
