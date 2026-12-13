import { useEffect, useState } from 'react'
import { Bell, ChevronRight } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAccount } from '../contexts/AccountContext'
import { useAuth } from '../contexts/AuthContext'
import { fetchGmailConnection, syncGmail } from '../lib/gmail'

const AUTO_SYNC_MIN_INTERVAL_MS = 10 * 60 * 1000
let autoSyncStarted = false

export default function PendingBanner() {
  const { accounts, tieneAcceso } = useAccount()
  const { session } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [count, setCount] = useState(0)
  const [syncing, setSyncing] = useState(false)
  const [needsReauth, setNeedsReauth] = useState(false)

  const loadCount = async () => {
    if (accounts.length === 0 || !session) return
    const { count: pending } = await supabase
      .from('expenses')
      .select('id', { count: 'exact', head: true })
      .in(
        'household_id',
        accounts.map((a) => a.id),
      )
      .eq('status', 'pending')
      .eq('created_by', session.user.id)
    setCount(pending ?? 0)
  }

  useEffect(() => {
    loadCount()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts.length, session?.user.id, location.pathname])

  useEffect(() => {
    const handler = () => loadCount()
    window.addEventListener('expenses-changed', handler)
    return () => window.removeEventListener('expenses-changed', handler)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts.length])

  useEffect(() => {
    if (autoSyncStarted) return
    autoSyncStarted = true

    const run = async () => {
      if (!tieneAcceso('gmail')) return
      const connection = await fetchGmailConnection()
      if (!connection) return
      if (connection.last_error === 'reauth_required') {
        setNeedsReauth(true)
        return
      }
      const lastSync = connection.last_synced_at ? new Date(connection.last_synced_at).getTime() : 0
      if (Date.now() - lastSync < AUTO_SYNC_MIN_INTERVAL_MS) return

      setSyncing(true)
      try {
        const result = await syncGmail()
        if (result.status === 'reauth_required') setNeedsReauth(true)
      } catch {
        // La sincronización automática es silenciosa; el detalle se ve en Ajustes.
      } finally {
        setSyncing(false)
      }
    }
    run()
  }, [])

  if (needsReauth) {
    return (
      <button
        onClick={() => navigate('/ajustes')}
        className="w-full bg-[var(--superficie-hundida)] px-4 py-2 text-left text-xs text-[var(--amarillo-texto)]"
      >
        Tu conexión con Gmail venció. Toca para reconectar ›
      </button>
    )
  }

  if (syncing) {
    return (
      <p className="bg-[var(--superficie-hundida)] px-4 py-2 text-xs text-[var(--tinta-suave)]">
        Sincronizando Gmail...
      </p>
    )
  }

  if (count === 0 || location.pathname === '/pendientes') return null

  return (
    <button
      onClick={() => navigate('/pendientes')}
      className="flex w-full items-center gap-2 bg-[var(--naranjo)] px-4 py-2 text-left text-xs font-medium text-[var(--sobre-naranjo)]"
    >
      <Bell size={14} strokeWidth={2} className="shrink-0" />
      {count} gasto{count > 1 ? 's' : ''} por clasificar · Revisar
      <ChevronRight size={14} strokeWidth={2} className="ml-auto shrink-0" />
    </button>
  )
}
