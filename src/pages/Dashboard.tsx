import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronRight, CircleAlert, TriangleAlert } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAccount } from '../contexts/AccountContext'
import { formatCLP, monthKey, monthsBack } from '../lib/format'
import MonthPicker from '../components/MonthPicker'
import ExpenseEvolutionChart from '../components/ExpenseEvolutionChart'
import Settlement from '../components/Settlement'
import { semaforoDe, type Semaforo } from '../lib/budget'
import type { Budget, Expense } from '../types'

const colores: Record<Semaforo, { borde: string; barra: string; texto: string }> = {
  verde: {
    borde: 'border-[var(--verde)]',
    barra: 'bg-[var(--verde)]',
    texto: 'text-[var(--verde-texto)]',
  },
  amarillo: {
    borde: 'border-[var(--amarillo)]',
    barra: 'bg-[var(--amarillo)]',
    texto: 'text-[var(--amarillo-texto)]',
  },
  rojo: {
    borde: 'border-[var(--rojo)]',
    barra: 'bg-[var(--rojo)]',
    texto: 'text-[var(--rojo-texto)]',
  },
}

export default function Dashboard() {
  const { currentAccount, categories, members, currentMember } = useAccount()
  const navigate = useNavigate()
  const [month, setMonth] = useState(() => monthKey(new Date()))
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [evolution, setEvolution] = useState<{ month: string; total: number }[]>([])
  const [abierta, setAbierta] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!currentAccount) return
    setLoading(true)
    const start = month
    const end = monthKey(
      new Date(
        new Date(`${month}T00:00:00`).setMonth(new Date(`${month}T00:00:00`).getMonth() + 1),
      ),
    )

    Promise.all([
      supabase
        .from('expenses')
        .select('*')
        .eq('household_id', currentAccount.id)
        .eq('status', 'categorized')
        .gte('expense_date', start)
        .lt('expense_date', end),
      supabase.from('budgets').select('*').eq('household_id', currentAccount.id).eq('month', month),
    ]).then(([{ data: exp }, { data: bud }]) => {
      setExpenses(exp ?? [])
      setBudgets(bud ?? [])
      setLoading(false)
    })
  }, [currentAccount, month])

  useEffect(() => {
    if (!currentAccount) return
    const months = monthsBack(6)
    const end = monthKey(new Date(new Date().setMonth(new Date().getMonth() + 1)))

    supabase
      .from('expenses')
      .select('amount, expense_date')
      .eq('household_id', currentAccount.id)
      .eq('status', 'categorized')
      .gte('expense_date', months[0])
      .lt('expense_date', end)
      .then(({ data }) => {
        const totals = new Map<string, number>()
        for (const row of data ?? []) {
          const key = `${row.expense_date.slice(0, 7)}-01`
          totals.set(key, (totals.get(key) ?? 0) + Number(row.amount))
        }
        setEvolution(months.map((m) => ({ month: m, total: totals.get(m) ?? 0 })))
      })
  }, [currentAccount])

  const total = useMemo(() => expenses.reduce((sum, e) => sum + Number(e.amount), 0), [expenses])

  const byCategory = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of expenses) {
      const key = e.category_id ?? 'sin-categoria'
      map.set(key, (map.get(key) ?? 0) + Number(e.amount))
    }
    // Una categoría con presupuesto aparece aunque no tenga gastos: un presupuesto intacto se
    // perdería de vista justo cuando conviene verlo.
    for (const b of budgets) {
      if (b.category_id && !map.has(b.category_id)) map.set(b.category_id, 0)
    }
    return [...map.entries()]
      .map(([categoryId, amount]) => {
        const budget = budgets.find((b) => b.category_id === categoryId)
        const presupuesto = budget ? Number(budget.amount) : null
        return {
          categoryId,
          name:
            categoryId === 'sin-categoria'
              ? 'Sin categoría'
              : (categories.find((c) => c.id === categoryId)?.name ?? 'Sin categoría'),
          amount,
          presupuesto,
          estado: semaforoDe(amount, presupuesto),
        }
      })
      .sort((a, b) => b.amount - a.amount)
  }, [expenses, categories, budgets])

  const byPerson = useMemo(() => {
    const rows = members.map((m) => ({
      key: m.user_id,
      name: m.display_name,
      amount: expenses
        .filter((e) => !e.is_shared && e.paid_by === m.user_id)
        .reduce((sum, e) => sum + Number(e.amount), 0),
    }))
    const shared = expenses.filter((e) => e.is_shared).reduce((sum, e) => sum + Number(e.amount), 0)
    return [...rows, { key: 'shared', name: 'En conjunto', amount: shared }]
  }, [expenses, members])

  const showByPerson = currentAccount?.type === 'shared' && members.length > 1
  const showSettlement = currentAccount?.type === 'shared' && members.length === 2

  const totalBudgeted = useMemo(
    () => budgets.reduce((sum, b) => sum + Number(b.amount), 0),
    [budgets],
  )
  const remaining = totalBudgeted - total

  return (
    <div className="flex flex-col gap-6 p-4 pb-6">
      <MonthPicker month={month} onChange={setMonth} />

      {/* El radio grande es lo que distingue a esta tarjeta: en el Resumen es la única que lo
          usa, y por eso se lee primero sin necesidad de rellenarla de color. */}
      <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie)] p-5">
        <p className="text-[11px] font-medium tracking-wide text-[var(--tinta-suave)] uppercase">
          Total gastado
        </p>
        <p className="mt-1 text-[34px] leading-[38px] font-bold tracking-[-0.6px]">
          {formatCLP(total)}
        </p>
        {totalBudgeted > 0 && (
          <p className="mt-2 text-[13px] text-[var(--tinta-suave)]">
            {remaining >= 0
              ? `Quedan ${formatCLP(remaining)} de ${formatCLP(totalBudgeted)} presupuestados`
              : `Te pasaste por ${formatCLP(-remaining)} de ${formatCLP(totalBudgeted)} presupuestados`}
          </p>
        )}
      </div>

      <ExpenseEvolutionChart data={evolution} />

      {showSettlement && currentAccount && (
        <Settlement
          accountId={currentAccount.id}
          accountName={currentAccount.name}
          members={members}
          currentUserId={currentMember?.user_id}
          month={month}
        />
      )}

      {showByPerson && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-[var(--tinta-suave)]">Por persona</h2>
          <div className="flex flex-col gap-2">
            {byPerson.map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-4 py-3"
              >
                <span className="text-sm">
                  {row.key === currentMember?.user_id ? `${row.name} (tú)` : row.name}
                </span>
                <span className="font-medium">{formatCLP(row.amount)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold text-[var(--tinta-suave)]">Por categoría</h2>
        <div className="flex flex-col gap-2">
          {loading && <p className="text-sm text-[var(--tinta-suave)]">Cargando...</p>}
          {!loading && byCategory.length === 0 && (
            <p className="text-sm text-[var(--tinta-suave)]">Sin gastos registrados este mes.</p>
          )}
          {byCategory.map((row) => {
            // Con presupuesto la barra mide cuánto de él se consumió; sin presupuesto, qué
            // porción del gasto del mes se llevó esta categoría.
            const pct =
              row.presupuesto !== null
                ? Math.min(100, Math.round((row.amount / row.presupuesto) * 100))
                : total > 0
                  ? Math.round((row.amount / total) * 100)
                  : 0
            const color = row.estado ? colores[row.estado] : null
            const abierto = abierta === row.categoryId
            const detalle = expenses
              .filter((e) => (e.category_id ?? 'sin-categoria') === row.categoryId)
              .sort((a, b) => Number(b.amount) - Number(a.amount))

            return (
              <div
                key={row.categoryId}
                className={`rounded-xl border bg-[var(--superficie)] px-4 py-3 ${
                  color ? color.borde : 'border-[var(--borde)]'
                }`}
              >
                <button
                  onClick={() => setAbierta(abierto ? null : row.categoryId)}
                  className="w-full text-left"
                >
                  <div className="mb-1 flex items-center gap-2 text-sm">
                    {abierto ? (
                      <ChevronDown
                        size={14}
                        strokeWidth={2}
                        className="shrink-0 text-[var(--tinta-suave)]"
                      />
                    ) : (
                      <ChevronRight
                        size={14}
                        strokeWidth={2}
                        className="shrink-0 text-[var(--tinta-suave)]"
                      />
                    )}
                    <span className="flex-1">{row.name}</span>
                    {row.estado === 'rojo' && (
                      <CircleAlert
                        size={14}
                        strokeWidth={2}
                        className="shrink-0 text-[var(--rojo-texto)]"
                      />
                    )}
                    {row.estado === 'amarillo' && (
                      <TriangleAlert
                        size={14}
                        strokeWidth={2}
                        className="shrink-0 text-[var(--amarillo-texto)]"
                      />
                    )}
                    <span className="font-medium">{formatCLP(row.amount)}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--superficie-hundida)]">
                    <div
                      className={`h-full rounded-full ${color ? color.barra : 'bg-[var(--tinta-tenue)]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {row.presupuesto !== null && color && (
                    <p className={`mt-1.5 text-xs ${color.texto}`}>
                      {row.amount <= row.presupuesto
                        ? `Quedan ${formatCLP(row.presupuesto - row.amount)} de ${formatCLP(row.presupuesto)}`
                        : `Te pasaste por ${formatCLP(row.amount - row.presupuesto)} de ${formatCLP(row.presupuesto)}`}
                    </p>
                  )}
                </button>

                {abierto && (
                  <div className="mt-3 flex flex-col gap-1 border-t border-[var(--borde)] pt-2">
                    {detalle.map((item) => (
                      <button
                        key={item.id}
                        onClick={() => navigate('/gastos', { state: { month, editId: item.id } })}
                        className="flex items-start justify-between gap-3 text-left text-xs"
                      >
                        <span className="min-w-0">
                          <span className="block truncate">{item.merchant ?? 'Gasto'}</span>
                          <span className="block text-[var(--tinta-suave)]">
                            {item.expense_date}
                          </span>
                        </span>
                        <span className="shrink-0 font-medium">
                          {formatCLP(Number(item.amount))}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
