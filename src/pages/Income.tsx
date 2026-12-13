import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAccount } from '../contexts/AccountContext'
import { formatCLP, monthKey } from '../lib/format'
import MonthPicker from '../components/MonthPicker'
import type { Expense, Income as IncomeType } from '../types'

export default function Income() {
  const { currentAccount, currentMember, members } = useAccount()
  const [month, setMonth] = useState(() => monthKey(new Date()))
  const [incomes, setIncomes] = useState<IncomeType[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)

  const load = async () => {
    if (!currentAccount) return
    const end = monthKey(
      new Date(
        new Date(`${month}T00:00:00`).setMonth(new Date(`${month}T00:00:00`).getMonth() + 1),
      ),
    )

    const [{ data: inc }, { data: exp }] = await Promise.all([
      supabase
        .from('incomes')
        .select('*')
        .eq('household_id', currentAccount.id)
        .gte('income_date', month)
        .lt('income_date', end)
        .order('income_date', { ascending: false }),
      supabase
        .from('expenses')
        .select('*')
        .eq('household_id', currentAccount.id)
        .eq('status', 'categorized')
        .gte('expense_date', month)
        .lt('expense_date', end),
    ])
    setIncomes(inc ?? [])
    setExpenses(exp ?? [])
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentAccount, month])

  const totalIncome = useMemo(() => incomes.reduce((s, i) => s + Number(i.amount), 0), [incomes])
  const totalExpense = useMemo(() => expenses.reduce((s, e) => s + Number(e.amount), 0), [expenses])
  const savings = totalIncome - totalExpense

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!currentAccount || !currentMember) return
    setSaving(true)
    await supabase.from('incomes').insert({
      household_id: currentAccount.id,
      user_id: currentMember.user_id,
      amount: Number(amount),
      description: description || null,
      income_date: new Date().toISOString().slice(0, 10),
    })
    setAmount('')
    setDescription('')
    setSaving(false)
    load()
  }

  return (
    <div className="flex flex-col gap-6 p-4 pb-6">
      <MonthPicker month={month} onChange={setMonth} />

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-3 text-center">
          <p className="text-xs text-[var(--tinta-suave)]">Ingresos</p>
          <p className="text-sm font-semibold">{formatCLP(totalIncome)}</p>
        </div>
        <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-3 text-center">
          <p className="text-xs text-[var(--tinta-suave)]">Gastos</p>
          <p className="text-sm font-semibold">{formatCLP(totalExpense)}</p>
        </div>
        <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-3 text-center">
          <p className="text-xs text-[var(--tinta-suave)]">Ahorro</p>
          <p
            className={`text-sm font-semibold ${savings < 0 ? 'text-[var(--rojo-texto)]' : 'text-[var(--verde-texto)]'}`}
          >
            {formatCLP(savings)}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-4"
      >
        <h2 className="text-sm font-semibold">Agregar ingreso</h2>
        <input
          required
          type="number"
          inputMode="numeric"
          min={1}
          placeholder="Monto (CLP)"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
        />
        <input
          placeholder="Descripción (ej. Sueldo, freelance)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="rounded-lg border border-[var(--borde-fuerte)] px-4 py-3 text-base outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
        />
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-[var(--naranjo)] px-4 py-3 font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
        >
          {saving ? 'Guardando...' : 'Guardar ingreso'}
        </button>
      </form>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-[var(--tinta-suave)]">Detalle</h2>
        <div className="flex flex-col gap-2">
          {incomes.length === 0 && (
            <p className="text-sm text-[var(--tinta-suave)]">Sin ingresos registrados este mes.</p>
          )}
          {incomes.map((inc) => (
            <div
              key={inc.id}
              className="flex items-center justify-between rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-4 py-3"
            >
              <div>
                <p className="text-sm">{inc.description ?? 'Ingreso'}</p>
                <p className="text-xs text-[var(--tinta-suave)]">
                  {members.find((m) => m.user_id === inc.user_id)?.display_name ?? '—'} ·{' '}
                  {inc.income_date}
                </p>
              </div>
              <span className="font-medium">{formatCLP(inc.amount)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
