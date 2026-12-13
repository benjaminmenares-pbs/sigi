import { useEffect, useState } from 'react'
import { CircleCheck } from 'lucide-react'
import { useAccount } from '../contexts/AccountContext'
import {
  disconnectGmail,
  fetchGmailConnection,
  isGmailConfigured,
  startGmailConnect,
  syncGmail,
  type GmailConnection,
} from '../lib/gmail'

const selectClass =
  'rounded-lg border border-[var(--borde-fuerte)] px-3 py-2 text-sm outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]'

function isoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function lastMonthRange() {
  const now = new Date()
  const first = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const last = new Date(now.getFullYear(), now.getMonth(), 0)
  return { from: isoDate(first), to: isoDate(last) }
}

function formatDateTime(iso: string | null) {
  if (!iso) return 'nunca'
  return new Intl.DateTimeFormat('es-CL', { dateStyle: 'short', timeStyle: 'short' }).format(
    new Date(iso),
  )
}

export default function GmailSection() {
  const { accounts, currentAccount } = useAccount()
  const [connection, setConnection] = useState<GmailConnection | null | undefined>(undefined)
  const [targetId, setTargetId] = useState('')
  const [backfill, setBackfill] = useState('7')
  const [busy, setBusy] = useState<'sync' | 'disconnect' | 'range' | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [range, setRange] = useState(() => lastMonthRange())

  const load = async () => setConnection(await fetchGmailConnection())

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    if (!targetId && currentAccount) setTargetId(currentAccount.id)
  }, [currentAccount, targetId])

  const handleSync = async () => {
    setBusy('sync')
    setMessage(null)
    try {
      const result = await syncGmail()
      if (result.status === 'ok') {
        setMessage(
          result.imported
            ? `Se importaron ${result.imported} gasto${result.imported > 1 ? 's' : ''} nuevo${result.imported > 1 ? 's' : ''}.`
            : 'Todo al día, no hay compras nuevas.',
        )
      } else if (result.status === 'reauth_required') {
        setMessage('La conexión venció. Desconecta y vuelve a conectar Gmail.')
      } else {
        setMessage('No se pudo sincronizar. Intenta de nuevo en un rato.')
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'No se pudo sincronizar.')
    }
    setBusy(null)
    load()
  }

  const handleImportRange = async () => {
    if (range.from > range.to) {
      setMessage('La fecha de inicio no puede ser posterior a la de término.')
      return
    }
    setBusy('range')
    setMessage(null)
    try {
      const result = await syncGmail(range)
      if (result.status === 'ok') {
        setMessage(
          result.imported
            ? `Se importaron ${result.imported} gasto${result.imported > 1 ? 's' : ''}. Revísalos en "Por categorizar".`
            : 'No se encontraron compras nuevas en ese periodo (las ya importadas no se duplican).',
        )
      } else if (result.status === 'reauth_required') {
        setMessage('La conexión venció. Desconecta y vuelve a conectar Gmail.')
      } else {
        setMessage('No se pudo importar. Intenta con un periodo más corto.')
      }
    } catch (e) {
      const detail = e instanceof Error ? e.message : ''
      setMessage(
        detail === 'range_too_long'
          ? 'El periodo no puede superar un año.'
          : 'No se pudo importar ese periodo.',
      )
    }
    setBusy(null)
    load()
  }

  const handleDisconnect = async () => {
    if (!window.confirm('¿Desconectar Gmail? Los gastos ya importados se mantienen.')) return
    setBusy('disconnect')
    await disconnectGmail()
    setBusy(null)
    setMessage(null)
    load()
  }

  const handleConnect = () => {
    const days = backfill === 'month' ? new Date().getDate() : Number(backfill)
    startGmailConnect(targetId, days)
  }

  const targetName = accounts.find((a) => a.id === connection?.target_account_id)?.name

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-4">
      {!isGmailConfigured() && (
        <p className="text-sm text-[var(--tinta-suave)]">
          Falta configurar la conexión con Google (VITE_GOOGLE_CLIENT_ID).
        </p>
      )}

      {isGmailConfigured() && connection === undefined && (
        <p className="text-sm text-[var(--tinta-suave)]">Cargando...</p>
      )}

      {isGmailConfigured() && connection === null && (
        <>
          <p className="text-sm text-[var(--tinta-suave)]">
            Conecta la cuenta de Gmail donde recibes los avisos de compra de Banco de Chile. La app
            solo lee esos correos y crea los gastos como pendientes de categorizar.
          </p>
          <label className="text-xs font-medium">¿A qué cuenta van los gastos?</label>
          <select
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            className={selectClass}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.type === 'personal' ? '👤' : '🏠'} {a.name}
              </option>
            ))}
          </select>
          <label className="text-xs font-medium">¿Desde cuándo importar?</label>
          <select
            value={backfill}
            onChange={(e) => setBackfill(e.target.value)}
            className={selectClass}
          >
            <option value="0">Solo desde ahora</option>
            <option value="7">Últimos 7 días</option>
            <option value="month">Desde el 1° de este mes</option>
          </select>
          <button
            onClick={handleConnect}
            disabled={!targetId}
            className="rounded-lg bg-[var(--naranjo)] px-4 py-3 text-sm font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
          >
            Conectar Gmail
          </button>
        </>
      )}

      {connection && (
        <>
          <div className="text-sm">
            <p className="flex items-center gap-2 font-medium">
              <CircleCheck
                size={16}
                strokeWidth={2}
                className="shrink-0 text-[var(--verde-texto)]"
              />
              {connection.email}
            </p>
            <p className="text-xs text-[var(--tinta-suave)]">
              Van a: {targetName ?? '—'} · Última sincronización:{' '}
              {formatDateTime(connection.last_synced_at)}
            </p>
            {connection.last_error === 'reauth_required' && (
              <p className="mt-1 text-xs text-[var(--amarillo-texto)]">
                La conexión venció. Desconecta y vuelve a conectar.
              </p>
            )}
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleSync}
              disabled={busy !== null}
              className="flex-1 rounded-lg bg-[var(--naranjo)] px-3 py-2 text-sm font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
            >
              {busy === 'sync' ? 'Sincronizando...' : 'Sincronizar ahora'}
            </button>
            <button
              onClick={handleDisconnect}
              disabled={busy !== null}
              className="rounded-lg border border-[var(--borde-fuerte)] px-3 py-2 text-sm"
            >
              Desconectar
            </button>
          </div>

          <div className="flex flex-col gap-2 border-t border-[var(--borde)] pt-3">
            <p className="text-xs font-medium">Importar un periodo anterior</p>
            <div className="flex gap-2">
              <input
                type="date"
                value={range.from}
                onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
                className={`${selectClass} flex-1`}
              />
              <input
                type="date"
                value={range.to}
                onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
                className={`${selectClass} flex-1`}
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setRange(lastMonthRange())}
                disabled={busy !== null}
                className="rounded-lg border border-[var(--borde-fuerte)] px-3 py-2 text-xs"
              >
                Mes pasado
              </button>
              <button
                onClick={handleImportRange}
                disabled={busy !== null}
                className="flex-1 rounded-lg border border-[var(--borde-fuerte)] px-3 py-2 text-sm font-medium disabled:opacity-50"
              >
                {busy === 'range' ? 'Importando...' : 'Importar periodo'}
              </button>
            </div>
            <p className="text-xs text-[var(--tinta-suave)]">
              Trae las compras de esas fechas como pendientes. Las que ya tienes no se duplican.
            </p>
          </div>
        </>
      )}

      {message && <p className="text-xs text-[var(--tinta-suave)]">{message}</p>}
    </div>
  )
}
