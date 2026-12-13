import { useEffect, useState } from 'react'
import { CircleCheck, FileDown, Lock, LockOpen } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { formatCLP, monthKey, monthLabel } from '../lib/format'
import { entregarPdf, generarPdfDelMes } from '../lib/pdf'
import { useAccount } from '../contexts/AccountContext'
import type { AccountMember, Expense, MonthClosure, Settlement as SettlementType } from '../types'

interface Props {
  accountId: string
  accountName: string
  members: AccountMember[]
  currentUserId?: string
  month: string
}

export default function Settlement({
  accountId,
  accountName,
  members,
  currentUserId,
  month,
}: Props) {
  const { categories } = useAccount()
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [settlements, setSettlements] = useState<SettlementType[]>([])
  const [closure, setClosure] = useState<MonthClosure | null>(null)
  const [loading, setLoading] = useState(true)
  const [draftAmount, setDraftAmount] = useState('')
  const [saving, setSaving] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const nextMonth = monthKey(
    new Date(new Date(`${month}T00:00:00`).setMonth(new Date(`${month}T00:00:00`).getMonth() + 1)),
  )

  const load = async () => {
    setLoading(true)
    const [{ data: exp }, { data: sett }, { data: cierre }] = await Promise.all([
      supabase
        .from('expenses')
        .select('*')
        .eq('household_id', accountId)
        .eq('status', 'categorized')
        .eq('is_shared', false)
        .not('paid_by', 'is', null)
        .gte('expense_date', month)
        .lt('expense_date', nextMonth),
      supabase
        .from('settlements')
        .select('*')
        .eq('household_id', accountId)
        .eq('month', month)
        .order('settled_date', { ascending: false }),
      supabase
        .from('month_closures')
        .select('*')
        .eq('household_id', accountId)
        .eq('month', month)
        .maybeSingle(),
    ])
    setExpenses(exp ?? [])
    setSettlements(sett ?? [])
    setClosure(cierre ?? null)
    setLoading(false)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, month])

  if (members.length !== 2) return null
  const [a, b] = members

  const paidByMember = new Map<string, number>()
  for (const e of expenses) {
    if (!e.paid_by) continue
    paidByMember.set(e.paid_by, (paidByMember.get(e.paid_by) ?? 0) + Number(e.amount))
  }
  const paidA = paidByMember.get(a.user_id) ?? 0
  const paidB = paidByMember.get(b.user_id) ?? 0

  // Cuánto le queda debiendo el otro por cada gasto, según cómo se cobra.
  const owedToPayer = (amount: number, split: Expense['split']) => {
    if (split === 'payer') return 0
    if (split === 'other') return amount
    return amount / 2
  }

  let rawBalanceA = 0
  for (const e of expenses) {
    if (!e.paid_by) continue
    const credit = owedToPayer(Number(e.amount), e.split ?? 'equal')
    rawBalanceA += e.paid_by === a.user_id ? credit : -credit
  }

  let adjustmentA = 0
  for (const s of settlements) {
    if (s.from_user_id === a.user_id) adjustmentA += Number(s.amount)
    if (s.to_user_id === a.user_id) adjustmentA -= Number(s.amount)
  }

  const effectiveBalanceA = rawBalanceA + adjustmentA
  const settled = Math.abs(effectiveBalanceA) < 1
  const debtor = effectiveBalanceA < 0 ? a : b
  const creditor = effectiveBalanceA < 0 ? b : a
  const owed = Math.abs(effectiveBalanceA)

  type SaldoPdf = { deudor: string; acreedor: string; monto: number } | null

  const descargarPdf = async (saldoPendiente: SaldoPdf) => {
    setPdfBusy(true)
    setError(null)
    try {
      const blob = await generarPdfDelMes({
        cuenta: accountName,
        month,
        expenses,
        categories,
        members,
        saldo: saldoPendiente,
      })
      await entregarPdf(blob, `Sigi ${accountName} ${month.slice(0, 7)}.pdf`)
    } catch {
      setError('No se pudo generar el PDF.')
    }
    setPdfBusy(false)
  }

  const handleSettle = async () => {
    const amount = Number(draftAmount || owed)
    if (!Number.isFinite(amount) || amount <= 0 || !currentUserId) return
    setSaving(true)
    setError(null)
    const { error } = await supabase.from('settlements').insert({
      household_id: accountId,
      from_user_id: debtor.user_id,
      to_user_id: creditor.user_id,
      amount,
      month,
      created_by: currentUserId,
    })

    if (error) {
      setSaving(false)
      setError(error.message)
      return
    }

    // Un abono parcial no cierra nada: el mes se congela solo cuando queda en cero.
    const quedaPendiente = Math.abs(owed - amount) >= 1
    if (!quedaPendiente) {
      const { error: errorCierre } = await supabase
        .from('month_closures')
        .insert({ household_id: accountId, month, closed_by: currentUserId })
      if (errorCierre) setError(errorCierre.message)
      else await descargarPdf(null)
    }

    setSaving(false)
    setDraftAmount('')
    load()
  }

  const handleReopen = async () => {
    if (
      !window.confirm(
        `¿Reabrir ${monthLabel(month)}? Vuelve a aceptar gastos y el saldo se recalcula.`,
      )
    )
      return
    setSaving(true)
    const { error } = await supabase
      .from('month_closures')
      .delete()
      .eq('id', closure?.id ?? '')
    setSaving(false)
    if (error) setError(error.message)
    else load()
  }

  const nameOf = (userId: string) => {
    const m = members.find((mm) => mm.user_id === userId)
    if (!m) return '—'
    return m.user_id === currentUserId ? `${m.display_name} (tú)` : m.display_name
  }

  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold text-[var(--tinta-suave)]">
        Saldo de {monthLabel(month)}
      </h2>
      <div className="flex flex-col gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-4">
        <div className="flex items-center justify-between text-sm">
          <span>{nameOf(a.user_id)}</span>
          <span className="font-medium">{formatCLP(paidA)}</span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span>{nameOf(b.user_id)}</span>
          <span className="font-medium">{formatCLP(paidB)}</span>
        </div>

        <div className="border-t border-[var(--borde)] pt-3">
          {loading ? (
            <p className="text-sm text-[var(--tinta-suave)]">Calculando...</p>
          ) : settled ? (
            <>
              <p className="flex items-center gap-2 text-sm font-medium text-[var(--verde-texto)]">
                <CircleCheck size={16} strokeWidth={2} />
                Mes saldado
              </p>
              {closure && (
                <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--tinta-suave)]">
                  <Lock size={12} strokeWidth={2} className="shrink-0" />
                  Cerrado: no acepta gastos nuevos ni cambios
                </p>
              )}
            </>
          ) : (
            <>
              <p className="mb-2 text-sm font-medium">
                {nameOf(debtor.user_id)} le debe a {nameOf(creditor.user_id)}{' '}
                <span className="text-[var(--tinta)]">{formatCLP(owed)}</span>
              </p>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  placeholder={String(owed)}
                  value={draftAmount}
                  onChange={(e) => setDraftAmount(e.target.value)}
                  className="flex-1 rounded-lg border border-[var(--borde-fuerte)] px-3 py-2 text-sm outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]"
                />
                <button
                  onClick={handleSettle}
                  disabled={saving}
                  className="rounded-lg bg-[var(--naranjo)] px-3 py-2 text-sm font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
                >
                  {saving ? '...' : 'Marcar como saldado'}
                </button>
              </div>
              <p className="mt-1 text-xs text-[var(--tinta-suave)]">
                Deja el monto vacío para saldar todo el mes, o escribe un abono parcial. Lo que
                quede sin saldar se mantiene en este mes, no pasa al siguiente. Al saldarlo completo
                el mes se cierra y se genera el PDF con el detalle.
              </p>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-[var(--borde)] pt-3">
          <button
            onClick={() =>
              descargarPdf(
                settled
                  ? null
                  : {
                      deudor: nameOf(debtor.user_id),
                      acreedor: nameOf(creditor.user_id),
                      monto: owed,
                    },
              )
            }
            disabled={pdfBusy || expenses.length === 0}
            className="flex items-center gap-1.5 text-xs font-medium text-[var(--naranjo-texto)] disabled:opacity-50"
          >
            <FileDown size={14} strokeWidth={2} />
            {pdfBusy ? 'Generando...' : 'PDF del mes'}
          </button>

          {closure && (
            <button
              onClick={handleReopen}
              disabled={saving}
              className="flex items-center gap-1.5 text-xs font-medium text-[var(--tinta-suave)] underline disabled:opacity-50"
            >
              <LockOpen size={14} strokeWidth={2} />
              Reabrir mes
            </button>
          )}
        </div>

        {error && <p className="text-sm text-[var(--rojo-texto)]">{error}</p>}

        {settlements.length > 0 && (
          <div className="border-t border-[var(--borde)] pt-3">
            <p className="mb-1 text-xs font-medium text-[var(--tinta-suave)]">Pagos de este mes</p>
            <ul className="flex flex-col gap-1">
              {settlements.slice(0, 5).map((s) => (
                <li key={s.id} className="text-xs text-[var(--tinta-suave)]">
                  {s.settled_date} · {nameOf(s.from_user_id)} → {nameOf(s.to_user_id)}:{' '}
                  {formatCLP(s.amount)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
