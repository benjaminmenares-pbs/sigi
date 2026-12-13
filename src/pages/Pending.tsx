import { useEffect, useState } from 'react'
import { CircleCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { useAccount } from '../contexts/AccountContext'
import { merchantKey } from '../../supabase/functions/_shared/bancochile.ts'
import PendingCard, { type PendingDraft as Draft } from '../components/PendingCard'
import type { Category, Expense } from '../types'

export default function Pending() {
  const { session } = useAuth()
  const { accounts, members } = useAccount()
  const [items, setItems] = useState<Expense[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const accountIds = accounts.map((a) => a.id)

  const load = async () => {
    if (accountIds.length === 0 || !session) return
    setLoading(true)
    const [{ data: expenses }, { data: cats }] = await Promise.all([
      supabase
        .from('expenses')
        .select('*')
        .in('household_id', accountIds)
        .eq('status', 'pending')
        .eq('created_by', session!.user.id)
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('categories').select('*').in('household_id', accountIds).order('name'),
    ])
    const rows: Expense[] = expenses ?? []
    setItems(rows)
    setCategories(cats ?? [])
    setDrafts(
      Object.fromEntries(
        rows.map((e) => [
          e.id,
          {
            accountId: e.household_id,
            categoryId: e.suggested_category_id ?? e.category_id ?? '',
            amount: e.currency === 'CLP' ? String(e.amount) : '',
            merchant: e.merchant ?? '',
            split: e.split ?? 'equal',
          },
        ]),
      ),
    )
    setLoading(false)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts.length, session?.user.id])

  // Al cambiar de cuenta, la categoría elegida ya no existe ahí: se busca una del
  // mismo nombre (las cuentas nacen con las mismas categorías por defecto).
  const changeAccount = (expenseId: string, accountId: string) => {
    setDrafts((d) => {
      const draft = d[expenseId]
      const previous = categories.find((c) => c.id === draft?.categoryId)
      const match = previous
        ? categories.find((c) => c.household_id === accountId && c.name === previous.name)
        : undefined
      return { ...d, [expenseId]: { ...draft, accountId, categoryId: match?.id ?? '' } }
    })
  }

  const setDraft = (id: string, patch: Partial<Draft>) => {
    if (patch.accountId) {
      changeAccount(id, patch.accountId)
      return
    }
    setDrafts((d) => ({ ...d, [id]: { ...d[id], ...patch } }))
  }

  const confirmOne = async (expense: Expense): Promise<'ok' | 'invalid' | 'error'> => {
    const draft = drafts[expense.id]
    if (!draft?.categoryId || !draft.accountId) return 'invalid'

    const monto = Number(draft.amount)
    if (!Number.isFinite(monto) || monto <= 0) return 'invalid'

    const { error } = await supabase
      .from('expenses')
      .update({
        household_id: draft.accountId,
        category_id: draft.categoryId,
        merchant: draft.merchant.trim() || expense.merchant,
        split: draft.split,
        status: 'categorized',
        amount: monto,
        currency: 'CLP',
      })
      .eq('id', expense.id)
    if (error) {
      setError(error.message)
      return 'error'
    }

    if (expense.merchant) {
      const pattern = merchantKey(expense.merchant)
      await Promise.all([
        supabase.from('merchant_category_rules').upsert(
          {
            household_id: draft.accountId,
            merchant_pattern: pattern,
            category_id: draft.categoryId,
          },
          { onConflict: 'household_id,merchant_pattern' },
        ),
        session &&
          supabase
            .from('merchant_account_rules')
            .upsert(
              { user_id: session.user.id, merchant_pattern: pattern, account_id: draft.accountId },
              { onConflict: 'user_id,merchant_pattern' },
            ),
      ])
    }
    return 'ok'
  }

  const finish = () => {
    window.dispatchEvent(new Event('expenses-changed'))
    load()
  }

  const handleConfirm = async (expense: Expense) => {
    setBusyId(expense.id)
    setError(null)
    const result = await confirmOne(expense)
    setBusyId(null)
    if (result === 'ok') finish()
    else if (result === 'invalid') {
      setError('Revisa el monto y elige una categoría antes de confirmar.')
    }
  }

  const handleConfirmAll = async () => {
    setBusyId('all')
    setError(null)
    for (const expense of items) {
      const d = drafts[expense.id]
      if (d?.categoryId && Number(d.amount) > 0) await confirmOne(expense)
    }
    setBusyId(null)
    finish()
  }

  const handleDiscard = async (expense: Expense) => {
    if (!window.confirm('¿Descartar este gasto? Se eliminará.')) return
    setBusyId(expense.id)
    await supabase.from('expenses').delete().eq('id', expense.id)
    setBusyId(null)
    finish()
  }

  const confirmable = items.filter(
    (e) => drafts[e.id]?.categoryId && Number(drafts[e.id]?.amount) > 0,
  ).length

  return (
    <div className="flex flex-col gap-4 p-4 pb-6">
      <h1 className="text-xl font-semibold">Gastos por clasificar</h1>

      {loading && <p className="text-sm text-[var(--tinta-suave)]">Cargando...</p>}
      {!loading && items.length === 0 && (
        <p className="flex items-center gap-2 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-4 text-sm">
          <CircleCheck size={16} strokeWidth={2} className="shrink-0 text-[var(--verde-texto)]" />
          No tienes gastos pendientes
        </p>
      )}

      {confirmable > 1 && (
        <button
          onClick={handleConfirmAll}
          disabled={busyId !== null}
          className="rounded-lg bg-[var(--naranjo)] px-4 py-3 text-sm font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
        >
          {busyId === 'all' ? 'Guardando...' : `Confirmar los ${confirmable} con categoría`}
        </button>
      )}

      {items.map((expense) => (
        <PendingCard
          key={expense.id}
          expense={expense}
          accounts={accounts}
          members={members}
          currentUserId={session?.user.id}
          categories={categories}
          draft={
            drafts[expense.id] ?? {
              accountId: expense.household_id,
              categoryId: '',
              amount: String(expense.amount),
              merchant: expense.merchant ?? '',
              split: 'equal',
            }
          }
          busy={busyId !== null}
          onDraftChange={(patch) => setDraft(expense.id, patch)}
          onConfirm={() => handleConfirm(expense)}
          onDiscard={() => handleDiscard(expense)}
        />
      ))}

      {error && <p className="text-sm text-[var(--rojo-texto)]">{error}</p>}
    </div>
  )
}
