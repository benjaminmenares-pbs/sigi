import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

interface Props {
  title: string
  subtitle?: string
  children: ReactNode
}

export default function SettingsPage({ title, subtitle, children }: Props) {
  const navigate = useNavigate()

  return (
    <div className="flex flex-col gap-4 p-4 pb-6">
      <button
        onClick={() => navigate('/ajustes')}
        className="self-start text-sm text-[var(--tinta-suave)]"
      >
        ‹ Ajustes
      </button>
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        {subtitle && <p className="text-sm text-[var(--tinta-suave)]">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}
