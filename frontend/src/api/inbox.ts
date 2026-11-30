import { api } from './client'
import type { InboxMessage } from './types'

export const inboxApi = {
  list: () => api.get<InboxMessage[]>('/inbox'),
  markRead: (id: number) => api.post<{ status: string }>(`/inbox/${id}/read`),
}
