import { api } from './client'
import type { PlayerSummary } from './types'

export interface BidResult {
  result: 'accepted' | 'counter' | 'rejected'
  message: string
  counter_amount?: number
  new_budget?: number
}

export const transfersApi = {
  search: (params: { q?: string; position?: string } = {}) => {
    const query = new URLSearchParams()
    if (params.q) query.set('q', params.q)
    if (params.position) query.set('position', params.position)
    const qs = query.toString()
    return api.get<PlayerSummary[]>(`/transfers/search${qs ? `?${qs}` : ''}`)
  },
  bid: (playerId: number, amount: number) => api.post<BidResult>('/transfers/bid', { player_id: playerId, amount }),
}
