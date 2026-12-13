import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

type Mode = 'signin' | 'signup' | 'magiclink' | 'forgot'

export default function Login() {
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setMessage(null)

    const { error } =
      mode === 'signup'
        ? await supabase.auth.signUp({ email, password })
        : await supabase.auth.signInWithPassword({ email, password })

    setLoading(false)
    if (error) {
      setError(error.message)
      return
    }
    if (mode === 'signup') {
      setMessage(
        'Cuenta creada. Si te pide confirmar el correo, revisa tu bandeja; si no, ya quedaste dentro.',
      )
    }
  }

  const handleMagicLink = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setMessage(null)
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    })
    setLoading(false)
    if (error) setError(error.message)
    else setMessage(`Te enviamos un link de acceso a ${email}.`)
  }

  const handleForgotPassword = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setMessage(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    })
    setLoading(false)
    if (error) setError(error.message)
    else setMessage(`Te enviamos un link para crear una nueva contraseña a ${email}.`)
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6">
      <div className="w-full max-w-sm">
        <h1 className="mb-1 text-2xl font-semibold">Sigi</h1>
        <p className="mb-6 text-sm text-[var(--tinta-suave)]">
          Gastos, presupuestos e ingresos en pareja.
        </p>

        {(mode === 'signin' || mode === 'signup') && (
          <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-3">
            <input
              type="email"
              required
              placeholder="tu@correo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-[var(--naranjo)] px-4 py-3 font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
            >
              {loading ? 'Cargando...' : mode === 'signup' ? 'Crear cuenta' : 'Iniciar sesión'}
            </button>

            <div className="flex items-center justify-between text-xs text-[var(--tinta-suave)]">
              <button
                type="button"
                onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
                className="underline"
              >
                {mode === 'signin'
                  ? '¿Primera vez? Crear cuenta'
                  : '¿Ya tienes cuenta? Inicia sesión'}
              </button>
              {mode === 'signin' && (
                <button type="button" onClick={() => setMode('forgot')} className="underline">
                  Olvidé mi contraseña
                </button>
              )}
            </div>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgotPassword} className="flex flex-col gap-3">
            <input
              type="email"
              required
              placeholder="tu@correo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-[var(--naranjo)] px-4 py-3 font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
            >
              {loading ? 'Enviando...' : 'Enviarme link para crear contraseña'}
            </button>
            <button type="button" onClick={() => setMode('signin')} className="text-xs underline">
              Volver
            </button>
          </form>
        )}

        {mode === 'magiclink' && (
          <form onSubmit={handleMagicLink} className="flex flex-col gap-3">
            <input
              type="email"
              required
              placeholder="tu@correo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-[var(--naranjo)] px-4 py-3 font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
            >
              {loading ? 'Enviando...' : 'Enviarme un link de acceso'}
            </button>
            <button type="button" onClick={() => setMode('signin')} className="text-xs underline">
              Volver a usar contraseña
            </button>
          </form>
        )}

        {mode !== 'magiclink' && mode !== 'forgot' && (
          <button
            onClick={() => setMode('magiclink')}
            className="mt-3 text-xs text-[var(--tinta-suave)] underline"
          >
            Prefiero un link de acceso por correo
          </button>
        )}

        {message && (
          <p className="mt-3 rounded-lg border border-[var(--borde)] bg-[var(--superficie)] p-3 text-sm">
            {message}
          </p>
        )}
        {error && <p className="mt-3 text-sm text-[var(--rojo-texto)]">{error}</p>}
      </div>
    </div>
  )
}
