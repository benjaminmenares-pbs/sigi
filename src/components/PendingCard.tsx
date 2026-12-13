import { formatMoney } from '../lib/format'
import type { Account, AccountMember, Category, Expense, ExpenseSplit } from '../types'

export interface PendingDraft {
  accountId: string
  categoryId: string
  amount: string
  merchant: string
  split: ExpenseSplit
}

interface Props {
  expense: Expense
  accounts: Account[]
  members: AccountMember[]
  currentUserId?: string
  categories: Category[]
  draft: PendingDraft
  busy: boolean
  onDraftChange: (patch: Partial<PendingDraft>) => void
  onConfirm: () => void
  onDiscard: () => void
}

const fieldClass =
  'rounded-lg border border-[var(--borde-fuerte)] px-3 py-2 text-sm outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]'

export default function PendingCard({
  expense,
  accounts,
  members,
  currentUserId,
  categories,
  draft,
  busy,
  onDraftChange,
  onConfirm,
  onDiscard,
}: Props) {
  const isForeign = expense.currency !== 'CLP'
  const wasSuggested = draft.categoryId !== '' && draft.categoryId === expense.suggested_category_id
  const accountCategories = categories.filter((c) => c.household_id === draft.accountId)
  const targetAccount = accounts.find((a) => a.id === draft.accountId)
  const otherPerson = members.find((m) => m.user_id !== currentUserId)
  const showSplit = targetAccount?.type === 'shared' && members.length === 2

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <input
            value={draft.merchant}
            onChange={(e) => onDraftChange({ merchant: e.target.value })}
            placeholder="Nombre del gasto"
            className="w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-sm font-medium outline-none hover:border-[var(--borde-fuerte)] focus:border-[var(--naranjo)]"
          />
          <p className="px-1 text-xs text-[var(--tinta-suave)]">
            {expense.expense_date}
            {expense.description ? ` · ${expense.description}` : ''}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 rounded-lg border border-transparent px-1 hover:border-[var(--borde-fuerte)] focus-within:border-[var(--naranjo)]">
          <span className="text-sm text-[var(--tinta-suave)]">$</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            value={draft.amount}
            onChange={(e) => onDraftChange({ amount: e.target.value })}
            className="w-24 bg-transparent py-0.5 text-left font-semibold outline-none"
          />
        </div>
      </div>

      {accounts.length > 1 && (
        <select
          value={draft.accountId}
          onChange={(e) => onDraftChange({ accountId: e.target.value })}
          className={fieldClass}
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.type === 'personal' ? '👤' : '🏠'} {a.name}
            </option>
          ))}
        </select>
      )}

      <select
        value={draft.categoryId}
        onChange={(e) => onDraftChange({ categoryId: e.target.value })}
        className={fieldClass}
      >
        <option value="">Elegir categoría...</option>
        {accountCategories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      {wasSuggested && (
        <p className="-mt-2 text-xs text-[var(--tinta-suave)]">Categoría sugerida</p>
      )}

      {showSplit && (
        <select
          value={draft.split}
          onChange={(e) => onDraftChange({ split: e.target.value as ExpenseSplit })}
          className={fieldClass}
        >
          <option value="equal">Mitad y mitad</option>
          <option value="payer">Todo mío</option>
          <option value="other">Todo de {otherPerson?.display_name ?? 'la otra persona'}</option>
        </select>
      )}

      {isForeign && (
        <p className="-mt-1 text-xs text-[var(--amarillo-texto)]">
          Compra en {expense.currency} por {formatMoney(expense.amount, expense.currency)}. Escribe
          arriba el equivalente en pesos.
        </p>
      )}

      <div className="flex gap-2">
        <button
          onClick={onDiscard}
          disabled={busy}
          className="rounded-lg border border-[var(--borde-fuerte)] px-3 py-2 text-sm"
        >
          Descartar
        </button>
        <button
          onClick={onConfirm}
          disabled={busy}
          className="flex-1 rounded-lg bg-[var(--naranjo)] px-3 py-2 text-sm font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
        >
          Confirmar
        </button>
      </div>
    </div>
  )
}
