import { NavLink } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { inboxApi } from '../api/inbox'
import { useSession } from '../hooks/useSession'

const NAV = [
  { to: '/', label: 'Dashboard', icon: '⚽' },
  { to: '/squad', label: 'Squad', icon: '👥' },
  { to: '/tactics', label: 'Tactics', icon: '📋' },
  { to: '/transfers', label: 'Transfers', icon: '🔁' },
  { to: '/fixtures', label: 'Fixtures', icon: '📅' },
  { to: '/league', label: 'Table', icon: '🏆' },
  { to: '/finances', label: 'Finances', icon: '💰' },
  { to: '/inbox', label: 'Inbox', icon: '✉️' },
]

export default function Sidebar() {
  const { data: session } = useSession()
  const { data: messages } = useQuery({
    queryKey: ['inbox'],
    queryFn: inboxApi.list,
    enabled: !!session?.club_id,
  })
  const unreadCount = messages?.filter((m) => !m.is_read).length ?? 0

  return (
    <>
      <aside className="fm-sidebar">
        <div className="fm-logo">
          <div className="fm-logo-badge">FM</div>
          <div className="fm-logo-text">
            <strong>FM SIM</strong>
            <span>25 / 26</span>
          </div>
        </div>
        <nav className="fm-nav">
          {NAV.map(({ to, label, icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : undefined)}>
              <span className="ico">{icon}</span>
              <span>{label}</span>
              {label === 'Inbox' && unreadCount > 0 && <span className="fm-nav-badge">{unreadCount}</span>}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="fm-mobile-topbar">
        <div className="fm-logo-badge">FM</div>
        <strong>FM Sim 25/26</strong>
      </div>
    </>
  )
}
