import { api } from './client'
import type { Fixture } from './types'

export const fixturesApi = {
  list: (params: { clubId?: number; played?: boolean } = {}) => {
    const query = new URLSearchParams()
    if (params.clubId !== undefined) query.set('club_id', String(params.clubId))
    if (params.played !== undefined) query.set('played', String(params.played))
    const qs = query.toString()
    return api.get<Fixture[]>(`/fixtures${qs ? `?${qs}` : ''}`)
  },
  get: (id: number) => api.get<Fixture>(`/fixtures/${id}`),
}
