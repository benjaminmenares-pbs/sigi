import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAccount } from '../contexts/AccountContext'

export default function Onboarding() {
  const { refresh } = useAccount()
  const [mode, setMode] = useState<'create' | 'join'>('create')
  const [displayName, setDisplayName] = useState('')
  const [householdName, setHouseholdName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const { error } = await supabase.rpc('create_household', {
      p_name: householdName,
      p_display_name: displayName,
    })
    setLoading(false)
    if (error) setError(error.message)
    else await refresh()
  }

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const { error } = await supabase.rpc('join_household', {
      p_invite_code: inviteCode.trim().toUpperCase(),
      p_display_name: displayName,
    })
    setLoading(false)
    if (error) setError(error.message)
    else await refresh()
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6">
      <div className="w-full max-w-sm">
        <h1 className="mb-1 text-2xl font-semibold">¡Bienvenido!</h1>
        <p className="mb-6 text-sm text-[var(--tinta-suave)]">
          Crea un hogar nuevo o únete al de tu pareja con un código de invitación.
        </p>

        <div className="mb-4 flex overflow-hidden rounded-lg border border-[var(--borde-fuerte)]">
          <button
            onClick={() => setMode('create')}
            className={`flex-1 px-3 py-2 text-sm font-medium ${mode === 'create' ? 'bg-[var(--naranjo)] text-[var(--sobre-naranjo)]' : ''}`}
          >
            Crear hogar
          </button>
          <button
            onClick={() => setMode('join')}
            className={`flex-1 px-3 py-2 text-sm font-medium ${mode === 'join' ? 'bg-[var(--naranjo)] text-[var(--sobre-naranjo)]' : ''}`}
          >
            Unirme con código
          </button>
        </div>

        <form
          onSubmit={mode === 'create' ? handleCreate : handleJoin}
          className="flex flex-col gap-3"
        >
          <input
            required
            placeholder="Tu nombre (ej. Benjamín)"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
          />

          {mode === 'create' ? (
            <input
              required
              placeholder="Nombre del hogar (ej. Benjamín y Pareja)"
              value={householdName}
              onChange={(e) => setHouseholdName(e.target.value)}
              className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
            />
          ) : (
            <input
              required
              placeholder="Código de invitación"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base uppercase outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
            />
          )}

          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-[var(--naranjo)] px-4 py-3 font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
          >
            {loading ? 'Guardando...' : mode === 'create' ? 'Crear hogar' : 'Unirme'}
          </button>
          {error && <p className="text-sm text-[var(--rojo-texto)]">{error}</p>}
        </form>
      </div>
    </div>
  )
}
