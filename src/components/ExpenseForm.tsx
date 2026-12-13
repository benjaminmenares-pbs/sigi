import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAccount } from '../contexts/AccountContext'
import { formatMoney } from '../lib/format'
import type { AccountMember, Category, Expense, ExpenseSplit } from '../types'

interface Props {
  initial?: Expense
  onSaved: () => void
  onCancel: () => void
  onDeleted?: () => void
}

/** El id de quien pagó, o 'shared' si el gasto va en conjunto. */
const EN_CONJUNTO = 'shared'

export default function ExpenseForm({ initial, onSaved, onCancel, onDeleted }: Props) {
  const { accounts, currentAccount, categories, currentMember } = useAccount()

  // Para poder mover el gasto a otra cuenta hacen falta las categorías y los
  // miembros de todas, no solo los de la cuenta activa.
  const [accountId, setAccountId] = useState(initial?.household_id ?? currentAccount?.id ?? '')
  const [allCategories, setAllCategories] = useState<Category[]>(categories)
  const [allMembers, setAllMembers] = useState<AccountMember[]>([])

  useEffect(() => {
    const ids = accounts.map((a) => a.id)
    if (ids.length === 0) return
    Promise.all([
      supabase.from('categories').select('*').in('household_id', ids).order('name'),
      supabase.from('household_members').select('*').in('household_id', ids),
    ]).then(([cats, mems]) => {
      setAllCategories(cats.data ?? [])
      setAllMembers(mems.data ?? [])
    })
  }, [accounts])

  const isForeign = Boolean(initial && initial.currency !== 'CLP')
  const [amount, setAmount] = useState(initial && !isForeign ? String(initial.amount) : '')
  const [categoryId, setCategoryId] = useState(
    initial?.category_id ?? initial?.suggested_category_id ?? '',
  )
  const [merchant, setMerchant] = useState(initial?.merchant ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [date, setDate] = useState(initial?.expense_date ?? new Date().toISOString().slice(0, 10))
  const [paidBy, setPaidBy] = useState<string>(
    initial?.is_shared ? EN_CONJUNTO : (initial?.paid_by ?? ''),
  )
  const [split, setSplit] = useState<ExpenseSplit>(initial?.split ?? 'equal')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const targetAccount = accounts.find((a) => a.id === accountId) ?? currentAccount
  const accountCategories = allCategories.filter((c) => c.household_id === accountId)
  const accountMembers = allMembers.filter((m) => m.household_id === accountId)
  const isSharedAccount = targetAccount?.type === 'shared' && accountMembers.length === 2

  // Por defecto pagué yo. Si se eligió a alguien que no es miembro de esta cuenta (pasa al
  // mover el gasto de cuenta), vuelve a mí.
  const paidByValido =
    paidBy === EN_CONJUNTO || accountMembers.some((m) => m.user_id === paidBy) ? paidBy : ''
  const paidByValue = paidByValido || currentMember?.user_id || ''

  const quienPago = accountMembers.find((m) => m.user_id === paidByValue)
  const elOtro = accountMembers.find((m) => m.user_id !== paidByValue)

  /** "mío" o "de Coni", para que las opciones de cobro se lean desde quien pagó. */
  const deQuien = (m?: AccountMember) =>
    m?.user_id === currentMember?.user_id ? 'mío' : `de ${m?.display_name ?? 'la otra persona'}`

  // Al cambiar de cuenta la categoría elegida ya no existe: se busca la del mismo nombre.
  const changeAccount = (nextId: string) => {
    const previous = allCategories.find((c) => c.id === categoryId)
    const match = previous
      ? allCategories.find((c) => c.household_id === nextId && c.name === previous.name)
      : undefined
    setAccountId(nextId)
    setCategoryId(match?.id ?? '')
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!currentAccount || !currentMember) return
    setSaving(true)
    setError(null)

    const isShared = isSharedAccount && paidByValue === EN_CONJUNTO
    const payload = {
      household_id: accountId,
      paid_by: isShared ? null : isSharedAccount ? paidByValue : currentMember.user_id,
      is_shared: isShared,
      split: isShared || !isSharedAccount ? 'equal' : split,
      category_id: categoryId || null,
      amount: Number(amount),
      currency: 'CLP',
      merchant: merchant || null,
      description: description || null,
      expense_date: date,
      status: categoryId ? ('categorized' as const) : ('pending' as const),
    }

    const { error } = initial
      ? await supabase.from('expenses').update(payload).eq('id', initial.id)
      : await supabase.from('expenses').insert({
          ...payload,
          created_by: currentMember.user_id,
          source: 'manual' as const,
        })

    setSaving(false)
    if (error) {
      setError(error.message)
      return
    }
    onSaved()
  }

  const handleDelete = async () => {
    if (!initial) return
    if (!window.confirm('¿Eliminar este gasto?')) return
    setDeleting(true)
    const { error } = await supabase.from('expenses').delete().eq('id', initial.id)
    setDeleting(false)
    if (error) {
      setError(error.message)
      return
    }
    onDeleted?.()
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      {accounts.length > 1 && (
        <>
          <label className="text-sm font-medium">Cuenta</label>
          <select
            value={accountId}
            onChange={(e) => changeAccount(e.target.value)}
            className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.type === 'personal' ? '👤' : '🏠'} {a.name}
              </option>
            ))}
          </select>
        </>
      )}

      <label className="text-sm font-medium">Monto (CLP)</label>
      {initial && isForeign && (
        <p className="-mt-2 text-xs text-[var(--tinta-suave)]">
          Compra original: {formatMoney(initial.amount, initial.currency)}. Ingresa el equivalente
          en CLP.
        </p>
      )}
      <input
        required
        type="number"
        inputMode="numeric"
        min={1}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
      />

      <label className="text-sm font-medium">Categoría</label>
      <select
        value={categoryId}
        onChange={(e) => setCategoryId(e.target.value)}
        className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
      >
        <option value="">Sin categorizar (lo hago después)</option>
        {accountCategories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>

      {isSharedAccount && (
        <>
          <label className="text-sm font-medium">¿Quién pagó?</label>
          <select
            value={paidByValue}
            onChange={(e) => setPaidBy(e.target.value)}
            className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
          >
            {accountMembers.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.user_id === currentMember?.user_id ? 'Yo' : m.display_name}
              </option>
            ))}
            <option value={EN_CONJUNTO}>En conjunto</option>
          </select>

          {paidByValue !== EN_CONJUNTO && (
            <>
              <label className="text-sm font-medium">¿Cómo se cobra?</label>
              <select
                value={split}
                onChange={(e) => setSplit(e.target.value as ExpenseSplit)}
                className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
              >
                <option value="equal">Mitad y mitad</option>
                <option value="payer">Todo {deQuien(quienPago)}</option>
                <option value="other">Todo {deQuien(elOtro)}</option>
              </select>
            </>
          )}
        </>
      )}

      <label className="text-sm font-medium">Nombre del gasto</label>
      <input
        placeholder="ej. Jumbo, Uber, arriendo"
        value={merchant}
        onChange={(e) => setMerchant(e.target.value)}
        className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
      />
      <input
        placeholder="Nota (opcional)"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
      />

      <label className="text-sm font-medium">Fecha</label>
      <input
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
      />

      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 font-medium"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="flex-1 rounded-lg bg-[var(--naranjo)] px-4 py-3 font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
        >
          {saving ? 'Guardando...' : 'Guardar'}
        </button>
      </div>

      {initial && (
        <button
          type="button"
          onClick={handleDelete}
          disabled={deleting}
          className="text-sm text-[var(--rojo-texto)] disabled:opacity-50"
        >
          {deleting ? 'Eliminando...' : 'Eliminar gasto'}
        </button>
      )}

      {error && <p className="text-sm text-[var(--rojo-texto)]">{error}</p>}
    </form>
  )
}
