import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  clearPendingConnect,
  completeGmailConnect,
  readPendingConnect,
  syncGmail,
} from '../lib/gmail'

export default function GmailCallback() {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true

    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    const state = params.get('state')
    const googleError = params.get('error')
    const pending = readPendingConnect()

    if (googleError) {
      setError(`Google canceló la conexión (${googleError}).`)
      return
    }
    if (!code || !pending || pending.state !== state) {
      setError('La conexión no es válida o expiró. Vuelve a Ajustes e inténtalo de nuevo.')
      return
    }

    const run = async () => {
      await completeGmailConnect(code, pending)
      clearPendingConnect()
      let imported = 0
      try {
        imported = (await syncGmail()).imported ?? 0
      } catch {
        // Si la primera sincronización falla, el detalle queda visible en Ajustes.
      }
      navigate(imported > 0 ? '/pendientes' : '/ajustes', { replace: true })
    }
    run().catch((e: Error) => setError(e.message))
  }, [navigate])

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      {error ? (
        <>
          <p className="text-sm text-[var(--rojo-texto)]">{error}</p>
          <button
            onClick={() => navigate('/ajustes', { replace: true })}
            className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-2 text-sm"
          >
            Volver a Ajustes
          </button>
        </>
      ) : (
        <p className="text-sm text-[var(--tinta-suave)]">Conectando tu Gmail...</p>
      )}
    </div>
  )
}
