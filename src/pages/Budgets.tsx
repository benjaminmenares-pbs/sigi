import { useEffect, useMemo, useState } from 'react'
import { CopyPlus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAccount } from '../contexts/AccountContext'
import { formatCLP, monthKey, monthLabel, shiftMonth } from '../lib/format'
import { semaforoDe } from '../lib/budget'
import MonthPicker from '../components/MonthPicker'
import BudgetProgress from '../components/BudgetProgress'
import type { Budget, Expense } from '../types'

const colores = {
  verde: { barra: 'bg-[var(--verde)]', texto: 'text-[var(--verde-texto)]' },
  amarillo: { barra: 'bg-[var(--amarillo)]', texto: 'text-[var(--amarillo-texto)]' },
  rojo: { barra: 'bg-[var(--rojo)]', texto: 'text-[var(--rojo-texto)]' },
}

export default function Budgets() {
  const { currentAccount, categories } = useAccount()
  const [month, setMonth] = useState(() => monthKey(new Date()))
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<string | null>(null)
  const [copiando, setCopiando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => {
    if (!currentAccount) return
    setAviso(null)
    const end = shiftMonth(month, 1)

    supabase
      .from('budgets')
      .select('*')
      .eq('household_id', currentAccount.id)
      .eq('month', month)
      .then(({ data }) => setBudgets(data ?? []))

    supabase
      .from('expenses')
      .select('*')
      .eq('household_id', currentAccount.id)
      .eq('status', 'categorized')
      .gte('expense_date', month)
      .lt('expense_date', end)
      .then(({ data }) => setExpenses(data ?? []))
  }, [currentAccount, month])

  const spentByCategory = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of expenses) {
      if (!e.category_id) continue
      map.set(e.category_id, (map.get(e.category_id) ?? 0) + Number(e.amount))
    }
    return map
  }, [expenses])

  const presupuestado = budgets.reduce((suma, b) => suma + Number(b.amount), 0)
  // Solo se cuenta lo gastado en categorías con presupuesto: comparar contra el gasto total
  // metería en la cuenta categorías que nadie presupuestó.
  const gastado = budgets.reduce((suma, b) => suma + (spentByCategory.get(b.category_id) ?? 0), 0)

  const handleSave = async (categoryId: string) => {
    if (!currentAccount) return
    const raw = drafts[categoryId]
    if (raw === undefined) return
    const amount = Number(raw)
    if (!Number.isFinite(amount) || amount < 0) return

    setSaving(categoryId)
    const { data } = await supabase
      .from('budgets')
      .upsert(
        { household_id: currentAccount.id, category_id: categoryId, month, amount },
        { onConflict: 'household_id,category_id,month' },
      )
      .select()
      .single()
    setSaving(null)
    if (data) {
      setBudgets((prev) => [...prev.filter((b) => b.category_id !== categoryId), data])
      setDrafts((d) => ({ ...d, [categoryId]: '' }))
    }
  }

  const handleCopiarAlSiguiente = async () => {
    if (!currentAccount || budgets.length === 0) return
    const siguiente = shiftMonth(month, 1)

    const { data: existentes } = await supabase
      .from('budgets')
      .select('id')
      .eq('household_id', currentAccount.id)
      .eq('month', siguiente)

    if (
      existentes &&
      existentes.length > 0 &&
      !window.confirm(
        `${monthLabel(siguiente)} ya tiene presupuestos definidos. ¿Reemplazarlos por los de este mes?`,
      )
    )
      return

    setCopiando(true)
    setAviso(null)
    const { error } = await supabase.from('budgets').upsert(
      budgets.map((b) => ({
        household_id: currentAccount.id,
        category_id: b.category_id,
        month: siguiente,
        amount: b.amount,
      })),
      { onConflict: 'household_id,category_id,month' },
    )
    setCopiando(false)
    setAviso(
      error
        ? error.message
        : `Listo: ${budgets.length} ${budgets.length === 1 ? 'presupuesto copiado' : 'presupuestos copiados'} a ${monthLabel(siguiente)}.`,
    )
  }

  return (
    <div className="flex flex-col gap-6 p-4 pb-6">
      <MonthPicker month={month} onChange={setMonth} />
      <h1 className="text-xl font-semibold">Presupuestos por categoría</h1>

      <BudgetProgress gastado={gastado} presupuestado={presupuestado} month={month} />

      {budgets.length > 0 && (
        <div>
          <button
            onClick={handleCopiarAlSiguiente}
            disabled={copiando}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--borde-fuerte)] px-4 py-3 text-sm font-medium disabled:opacity-50"
          >
            <CopyPlus size={16} strokeWidth={2} />
            {copiando ? 'Copiando...' : `Copiar a ${monthLabel(shiftMonth(month, 1))}`}
          </button>
          {aviso && <p className="mt-2 text-xs text-[var(--tinta-suave)]">{aviso}</p>}
        </div>
      )}

      <div className="flex flex-col gap-3">
        {categories.map((cat) => {
          const budget = budgets.find((b) => b.category_id === cat.id)
          const spent = spentByCategory.get(cat.id) ?? 0
          const budgetAmount = budget ? Number(budget.amount) : 0
          const pct = budgetAmount > 0 ? Math.min(100, Math.round((spent / budgetAmount) * 100)) : 0
          const estado = semaforoDe(spent, budgetAmount > 0 ? budgetAmount : null)
          const color = estado ? colores[estado] : null

          return (
            <div
              key={cat.id}
              className="rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-4"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-medium">{cat.name}</span>
                <span className={`text-sm ${color ? color.texto : 'text-[var(--tinta-suave)]'}`}>
                  {formatCLP(spent)} {budgetAmount > 0 && `/ ${formatCLP(budgetAmount)}`}
                </span>
              </div>

              {budgetAmount > 0 && (
                <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--superficie-hundida)]">
                  <div
                    className={`h-full rounded-full ${color ? color.barra : 'bg-[var(--tinta-tenue)]'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  placeholder={budgetAmount > 0 ? String(budgetAmount) : 'Presupuesto mensual'}
                  value={drafts[cat.id] ?? ''}
                  onChange={(e) => setDrafts((d) => ({ ...d, [cat.id]: e.target.value }))}
                  className="flex-1 rounded-lg border border-[var(--borde-fuerte)] bg-[var(--superficie)] px-3 py-2 text-sm outline-none focus:border-[var(--naranjo)]"
                />
                <button
                  onClick={() => handleSave(cat.id)}
                  disabled={saving === cat.id}
                  className="rounded-lg bg-[var(--naranjo)] px-3 py-2 text-sm font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
                >
                  {saving === cat.id ? '...' : 'Guardar'}
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
