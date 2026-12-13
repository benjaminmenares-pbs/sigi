import { useNavigate } from 'react-router-dom'
import { ChevronDown, House, User } from 'lucide-react'
import { useAccount } from '../contexts/AccountContext'

export default function AccountHeader() {
  const { currentAccount } = useAccount()
  const navigate = useNavigate()

  if (!currentAccount) return null

  return (
    <button
      onClick={() => navigate('/cuentas')}
      className="sticky top-0 z-10 flex w-full items-center justify-between gap-2 border-b border-[var(--borde)] bg-[var(--superficie)]/95 px-4 py-2.5 text-left backdrop-blur"
    >
      <span className="flex items-center gap-2 text-sm font-medium">
        {currentAccount.type === 'personal' ? (
          <User size={16} strokeWidth={1.75} className="text-[var(--tinta-suave)]" />
        ) : (
          <House size={16} strokeWidth={1.75} className="text-[var(--tinta-suave)]" />
        )}
        {currentAccount.name}
      </span>
      <span className="flex items-center gap-1 text-xs text-[var(--tinta-suave)]">
        Cambiar
        <ChevronDown size={14} strokeWidth={1.75} />
      </span>
    </button>
  )
}
