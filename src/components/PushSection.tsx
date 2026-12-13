import { useEffect, useState } from 'react'
import { CircleCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import {
  disablePush,
  enablePush,
  getPushState,
  isPushConfigured,
  sendTestPush,
  type PushState,
} from '../lib/push'

const DEFAULT_HOUR = 21

export default function PushSection() {
  const { session } = useAuth()
  const [state, setState] = useState<PushState | 'loading'>('loading')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [hour, setHour] = useState(DEFAULT_HOUR)
  const [savingHour, setSavingHour] = useState(false)

  useEffect(() => {
    getPushState()
      .then(setState)
      .catch(() => setState('unsupported'))
  }, [])

  useEffect(() => {
    if (!session) return
    supabase
      .from('user_preferences')
      .select('reminder_hour')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setHour(data.reminder_hour)
      })
  }, [session])

  const handleHourChange = async (value: number) => {
    if (!session) return
    setHour(value)
    setSavingHour(true)
    setMessage(null)
    const { error } = await supabase
      .from('user_preferences')
      .upsert(
        { user_id: session.user.id, reminder_hour: value, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' },
      )
    setSavingHour(false)
    setMessage(
      error ? error.message : `Listo, te avisaremos a las ${String(value).padStart(2, '0')}:00.`,
    )
  }

  const run = async (action: () => Promise<PushState>) => {
    setBusy(true)
    setMessage(null)
    try {
      setState(await action())
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'No se pudo cambiar la configuración.')
    }
    setBusy(false)
  }

  const handleTest = async () => {
    setBusy(true)
    setMessage(null)
    try {
      const result = await sendTestPush()
      setMessage(
        result.sent > 0
          ? 'Enviada. Debería llegarte en unos segundos.'
          : 'No se pudo entregar. Prueba desactivando y activando de nuevo.',
      )
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'No se pudo enviar la prueba.')
    }
    setBusy(false)
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-4">
      <p className="text-sm text-[var(--tinta-suave)]">
        Cada día a la hora que elijas revisamos tus correos del banco y, si quedaron gastos sin
        categorizar, te avisamos. Si no hay nada pendiente, no te molestamos.
      </p>

      <div className="flex items-center justify-between gap-3">
        <label htmlFor="reminder-hour" className="text-sm">
          Hora del aviso
        </label>
        <select
          id="reminder-hour"
          value={hour}
          disabled={savingHour}
          onChange={(e) => handleHourChange(Number(e.target.value))}
          className="rounded-lg border border-[var(--borde-fuerte)] px-3 py-2 text-sm outline-none focus:border-[var(--naranjo)] disabled:opacity-50 bg-[var(--superficie)]"
        >
          {Array.from({ length: 24 }, (_, h) => (
            <option key={h} value={h}>
              {String(h).padStart(2, '0')}:00
            </option>
          ))}
        </select>
      </div>

      {!isPushConfigured() && (
        <p className="text-sm text-[var(--tinta-suave)]">
          Falta configurar las llaves de notificaciones.
        </p>
      )}

      {state === 'loading' && <p className="text-sm text-[var(--tinta-suave)]">Cargando...</p>}

      {state === 'needs-install' && (
        <p className="text-sm text-[var(--amarillo-texto)]">
          En iPhone las notificaciones solo funcionan si agregas la app a la pantalla de inicio:
          botón compartir → "Agregar a pantalla de inicio". Luego ábrela desde ese ícono y vuelve
          aquí.
        </p>
      )}

      {state === 'unsupported' && (
        <p className="text-sm text-[var(--tinta-suave)]">
          Este navegador no soporta notificaciones.
        </p>
      )}

      {state === 'denied' && (
        <p className="text-sm text-[var(--amarillo-texto)]">
          Bloqueaste las notificaciones para este sitio. Actívalas en los ajustes del navegador y
          vuelve a entrar.
        </p>
      )}

      {state === 'off' && (
        <button
          onClick={() => run(enablePush)}
          disabled={busy || !isPushConfigured()}
          className="rounded-lg bg-[var(--naranjo)] px-4 py-3 text-sm font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
        >
          {busy ? 'Activando...' : 'Activar notificaciones'}
        </button>
      )}

      {state === 'on' && (
        <>
          <p className="flex items-center gap-2 text-sm font-medium">
            <CircleCheck size={16} strokeWidth={2} className="shrink-0 text-[var(--verde-texto)]" />
            Notificaciones activadas en este dispositivo
          </p>
          <div className="flex gap-2">
            <button
              onClick={handleTest}
              disabled={busy}
              className="flex-1 rounded-lg bg-[var(--naranjo)] px-3 py-2 text-sm font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
            >
              {busy ? '...' : 'Enviar prueba'}
            </button>
            <button
              onClick={() => run(disablePush)}
              disabled={busy}
              className="rounded-lg border border-[var(--borde-fuerte)] px-3 py-2 text-sm"
            >
              Desactivar
            </button>
          </div>
        </>
      )}

      {message && <p className="text-xs text-[var(--tinta-suave)]">{message}</p>}
    </div>
  )
}
