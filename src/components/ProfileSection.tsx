import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { useAccount } from '../contexts/AccountContext'

const fieldClass =
  'flex-1 rounded-lg border border-[var(--borde-fuerte)] px-3 py-2 text-sm outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]'

export default function ProfileSection() {
  const { session } = useAuth()
  const { currentMember, refresh } = useAccount()
  const [name, setName] = useState('')
  const [savingName, setSavingName] = useState(false)
  const [nameMessage, setNameMessage] = useState<string | null>(null)

  const [password, setPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null)

  useEffect(() => {
    if (currentMember) setName(currentMember.display_name)
  }, [currentMember])

  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault()
    if (!session || !name.trim()) return
    setSavingName(true)
    setNameMessage(null)
    // El nombre se guarda por cuenta, pero es tuyo: se actualiza en todas a la vez.
    const { error } = await supabase
      .from('household_members')
      .update({ display_name: name.trim() })
      .eq('user_id', session.user.id)
    setSavingName(false)
    setNameMessage(error ? error.message : 'Nombre actualizado.')
    if (!error) refresh()
  }

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault()
    setSavingPassword(true)
    setPasswordMessage(null)
    const { error } = await supabase.auth.updateUser({ password })
    setSavingPassword(false)
    setPassword('')
    setPasswordMessage(error ? error.message : 'Contraseña actualizada.')
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-4">
      <div>
        <p className="text-xs text-[var(--tinta-suave)]">Correo</p>
        <p className="text-sm">{session?.user.email}</p>
      </div>

      <form onSubmit={handleSaveName} className="flex flex-col gap-2">
        <label className="text-xs font-medium">Nombre</label>
        <div className="flex gap-2">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={fieldClass}
          />
          <button
            type="submit"
            disabled={savingName || name.trim() === currentMember?.display_name}
            className="rounded-lg bg-[var(--naranjo)] px-3 py-2 text-sm font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
          >
            {savingName ? '...' : 'Guardar'}
          </button>
        </div>
        <p className="text-xs text-[var(--tinta-suave)]">Así te ven en las cuentas compartidas.</p>
        {nameMessage && <p className="text-xs text-[var(--tinta-suave)]">{nameMessage}</p>}
      </form>

      <form onSubmit={handleChangePassword} className="flex flex-col gap-2">
        <label className="text-xs font-medium">Cambiar contraseña</label>
        <div className="flex gap-2">
          <input
            type="password"
            required
            minLength={6}
            placeholder="Nueva contraseña"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={fieldClass}
          />
          <button
            type="submit"
            disabled={savingPassword}
            className="rounded-lg bg-[var(--naranjo)] px-3 py-2 text-sm font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
          >
            {savingPassword ? '...' : 'Guardar'}
          </button>
        </div>
        {passwordMessage && <p className="text-xs text-[var(--tinta-suave)]">{passwordMessage}</p>}
      </form>
    </div>
  )
}
