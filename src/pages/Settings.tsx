import { useEffect, useState, type ComponentType } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, Info, Lock, Mail, RefreshCw, Bell, Tag, User, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { useAccount } from '../contexts/AccountContext'
import { fetchGmailConnection } from '../lib/gmail'
import { getPushState } from '../lib/push'

interface RowProps {
  Icon: ComponentType<{ size?: number; strokeWidth?: number; className?: string }>
  label: string
  value?: string
  onClick: () => void
}

function Row({ Icon, label, value, onClick }: RowProps) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-3 border-b border-[var(--borde)] bg-[var(--superficie)] px-4 py-3 text-left last:border-b-0"
    >
      <Icon size={18} strokeWidth={1.75} className="shrink-0 text-[var(--tinta-suave)]" />
      <span className="flex-1 text-sm">{label}</span>
      {value && (
        <span className="max-w-[45%] truncate text-xs text-[var(--tinta-suave)]">{value}</span>
      )}
      <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-[var(--tinta-suave)]" />
    </button>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-[var(--tinta-suave)]">
        {title}
      </h2>
      <div className="overflow-hidden rounded-xl border border-[var(--borde)]">{children}</div>
    </section>
  )
}

export default function Settings() {
  const { session } = useAuth()
  const { currentAccount, currentMember, members, accounts, categories, tieneAcceso } = useAccount()
  const navigate = useNavigate()
  const [gmailEmail, setGmailEmail] = useState<string | null>(null)
  const [reminder, setReminder] = useState<string>('')

  useEffect(() => {
    fetchGmailConnection().then((c) => setGmailEmail(c?.email ?? null))
  }, [])

  useEffect(() => {
    if (!session) return
    Promise.all([
      getPushState().catch(() => 'unsupported' as const),
      supabase
        .from('user_preferences')
        .select('reminder_hour')
        .eq('user_id', session.user.id)
        .maybeSingle(),
    ]).then(([state, { data }]) => {
      const hour = String(data?.reminder_hour ?? 21).padStart(2, '0')
      setReminder(state === 'on' ? `${hour}:00` : 'Desactivado')
    })
  }, [session])

  return (
    <div className="flex flex-col gap-6 p-4 pb-6">
      <h1 className="text-xl font-semibold">Ajustes</h1>

      <Group title="Cuenta personal">
        <Row
          Icon={User}
          label="Mi perfil"
          value={currentMember?.display_name}
          onClick={() => navigate('/ajustes/perfil')}
        />
        <Row
          Icon={Bell}
          label="Recordatorio diario"
          value={reminder}
          onClick={() => navigate('/ajustes/notificaciones')}
        />
        {tieneAcceso('gmail') && (
          <Row
            Icon={Mail}
            label="Gastos automáticos"
            value={gmailEmail ?? 'Sin conectar'}
            onClick={() => navigate('/ajustes/gmail')}
          />
        )}
      </Group>

      <Group title={currentAccount?.name ?? 'Esta cuenta'}>
        <Row
          Icon={Tag}
          label="Categorías"
          value={`${categories.length}`}
          onClick={() => navigate('/categorias')}
        />
        <Row
          Icon={currentAccount?.type === 'personal' ? Lock : Users}
          label="Miembros e invitación"
          value={
            currentAccount?.type === 'personal'
              ? 'Solo tuya'
              : `${members.length} ${members.length === 1 ? 'persona' : 'personas'}`
          }
          onClick={() => navigate('/cuentas')}
        />
        <Row
          Icon={RefreshCw}
          label="Tus cuentas"
          value={`${accounts.length} ${accounts.length === 1 ? 'cuenta' : 'cuentas'}`}
          onClick={() => navigate('/cuentas')}
        />
      </Group>

      <Group title="Más">
        <Row Icon={Info} label="Acerca de" onClick={() => navigate('/ajustes/acerca')} />
      </Group>

      <button
        onClick={() => supabase.auth.signOut()}
        className="rounded-xl border border-[var(--rojo)] bg-[var(--superficie)] px-4 py-3 text-sm font-medium text-[var(--rojo-texto)]"
      >
        Cerrar sesión
      </button>
    </div>
  )
}
