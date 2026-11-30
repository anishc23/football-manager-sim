import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import PageHeader from '../components/PageHeader'
import { inboxApi } from '../api/inbox'

function formatDate(iso: string | null): string {
  if (!iso) return 'Recent'
  return new Date(iso).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function Inbox() {
  const { data: messages } = useQuery({ queryKey: ['inbox'], queryFn: inboxApi.list })
  const queryClient = useQueryClient()
  const markRead = useMutation({
    mutationFn: (id: number) => inboxApi.markRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['inbox'] }),
  })
  const [expandedId, setExpandedId] = useState<number | null>(null)

  function toggle(id: number, isRead: boolean) {
    setExpandedId((current) => (current === id ? null : id))
    if (!isRead) markRead.mutate(id)
  }

  return (
    <>
      <PageHeader title="Manager Inbox" />
      <div className="card">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
          {messages?.map((message) => {
            const expanded = expandedId === message.id
            return (
              <div key={message.id} style={{ background: 'rgba(255,255,255,0.05)', borderRadius: 6 }}>
                <div
                  onClick={() => toggle(message.id, message.is_read)}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '14px 16px', cursor: 'pointer',
                    borderLeft: `3px solid ${!message.is_read ? '#1fd6c2' : '#30363d'}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ width: 8, height: 8, background: !message.is_read ? '#1fd6c2' : 'transparent', borderRadius: '50%', display: 'inline-block', flexShrink: 0 }} />
                    <div>
                      <div style={{ fontWeight: !message.is_read ? 'bold' : 'normal', fontFamily: 'var(--font-display)', fontSize: '1rem', color: !message.is_read ? '#1fd6c2' : undefined }}>
                        {message.subject}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
                        {formatDate(message.date_sent)} · From: Board of Directors
                      </div>
                    </div>
                  </div>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', transition: 'transform 0.2s', transform: expanded ? 'rotate(180deg)' : undefined }}>▼</span>
                </div>
                {expanded && (
                  <div style={{ padding: '0 16px 16px 40px', color: 'var(--text-color)', fontFamily: 'var(--font-mono)', fontSize: '0.9rem', lineHeight: 1.6, borderLeft: '3px solid #30363d' }}>
                    {message.message}
                  </div>
                )}
              </div>
            )
          })}
          {messages?.length === 0 && <p className="text-muted">No messages yet.</p>}
        </div>
      </div>
    </>
  )
}
