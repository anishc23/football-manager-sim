import { api } from './client'
import type { Session } from './types'

export const sessionApi = {
  get: () => api.get<Session>('/session'),
  selectClub: (clubId: number) => api.post<Session>('/session/select-club', { club_id: clubId }),
  switchClub: () => api.post<{ status: string }>('/session/switch-club'),
  newGame: () => api.post<{ status: string }>('/session/new-game'),
}
