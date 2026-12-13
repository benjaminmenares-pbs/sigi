import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'

export default function ResetPassword() {
  const { clearPasswordRecovery } = useAuth()
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    setSaving(false)
    if (error) {
      setError(error.message)
      return
    }
    clearPasswordRecovery()
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6">
      <div className="w-full max-w-sm">
        <h1 className="mb-1 text-2xl font-semibold">Crear nueva contraseña</h1>
        <p className="mb-6 text-sm text-[var(--tinta-suave)]">
          Elige una contraseña para tu cuenta.
        </p>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input
            type="password"
            required
            minLength={6}
            placeholder="Nueva contraseña"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
          />
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[var(--naranjo)] px-4 py-3 font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Guardar contraseña'}
          </button>
          {error && <p className="text-sm text-[var(--rojo-texto)]">{error}</p>}
        </form>
      </div>
    </div>
  )
}
