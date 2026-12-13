import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAccount } from '../contexts/AccountContext'
import SettingsPage from '../components/SettingsPage'

export default function Categories() {
  const { currentAccount, categories, refresh } = useAccount()
  const [newCategory, setNewCategory] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault()
    if (!currentAccount || !newCategory.trim()) return
    setSaving(true)
    setError(null)
    const { error } = await supabase
      .from('categories')
      .insert({ household_id: currentAccount.id, name: newCategory.trim() })
    setSaving(false)
    if (error) {
      setError(
        error.message.includes('duplicate')
          ? 'Ya existe una categoría con ese nombre.'
          : error.message,
      )
      return
    }
    setNewCategory('')
    refresh()
  }

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`¿Eliminar "${name}"? Los gastos que la usaban quedan sin categoría.`))
      return
    const { error } = await supabase.from('categories').delete().eq('id', id)
    if (error) setError(error.message)
    else refresh()
  }

  return (
    <SettingsPage
      title="Categorías"
      subtitle={`De la cuenta ${currentAccount?.name ?? ''}. Cada cuenta tiene las suyas.`}
    >
      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          placeholder="Nueva categoría"
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
          className="flex-1 rounded-lg border border-[var(--borde-fuerte)] px-3 py-2 text-sm outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
        />
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-[var(--naranjo)] px-3 py-2 text-sm font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
        >
          Agregar
        </button>
      </form>

      <div className="flex flex-col gap-2">
        {categories.map((cat) => (
          <div
            key={cat.id}
            className="flex items-center justify-between rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-4 py-3"
          >
            <span className="text-sm">{cat.name}</span>
            {cat.is_default ? (
              <span className="text-xs text-[var(--tinta-suave)]">Por defecto</span>
            ) : (
              <button
                onClick={() => handleDelete(cat.id, cat.name)}
                className="text-xs text-[var(--rojo-texto)]"
              >
                Eliminar
              </button>
            )}
          </div>
        ))}
      </div>

      {error && <p className="text-sm text-[var(--rojo-texto)]">{error}</p>}
    </SettingsPage>
  )
}
