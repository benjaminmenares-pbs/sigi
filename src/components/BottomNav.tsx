import { NavLink } from 'react-router-dom'
import { ChartPie, Receipt, Target, Wallet, Settings } from 'lucide-react'

const tabs = [
  { to: '/', label: 'Resumen', Icon: ChartPie },
  { to: '/gastos', label: 'Gastos', Icon: Receipt },
  { to: '/presupuestos', label: 'Presupuestos', Icon: Target },
  { to: '/ingresos', label: 'Ingresos', Icon: Wallet },
  { to: '/ajustes', label: 'Ajustes', Icon: Settings },
]

export default function BottomNav() {
  return (
    <nav className="sticky bottom-0 flex border-t border-[var(--borde)] bg-[var(--superficie)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      {tabs.map(({ to, label, Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          className={({ isActive }) =>
            `flex flex-1 flex-col items-center gap-1 py-2 text-[11px] ${
              isActive ? 'text-[var(--naranjo-texto)]' : 'text-[var(--tinta-suave)]'
            }`
          }
        >
          <Icon size={20} strokeWidth={1.75} aria-hidden />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
