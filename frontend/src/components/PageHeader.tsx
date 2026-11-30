import type { ReactNode } from 'react'

export default function PageHeader({ title, actions }: { title: ReactNode; actions?: ReactNode }) {
  return (
    <header className="fm-header">
      <h1>{title}</h1>
      {actions}
    </header>
  )
}
