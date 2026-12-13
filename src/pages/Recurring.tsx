import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarSync, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAccount } from '../contexts/AccountContext'
import { formatCLP, monthKey, monthLabel } from '../lib/format'
import type { RecurringExpense } from '../types'

const fieldClass =
  'rounded-lg border border-[var(--borde-fuerte)] px-3 py-2 text-sm outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]'

type Modo = 'membresia' | 'cuotas'

export default function Recurring() {
  const { currentAccount, categories, currentMember } = useAccount()
  const navigate = useNavigate()
  const [reglas, setReglas] = useState<RecurringExpense[]>([])
  const [mostrarForm, setMostrarForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [modo, setModo] = useState<Modo>('membresia')
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [day, setDay] = useState('1')
  const [cuotas, setCuotas] = useState('12')
  const [desde, setDesde] = useState(() => monthKey(new Date()).slice(0, 7))

  const load = async () => {
    if (!currentAccount) return
    const { data } = await supabase
      .from('recurring_expenses')
      .select('*')
      .eq('household_id', currentAccount.id)
      .order('is_active', { ascending: false })
      .order('created_at', { ascending: false })
    setReglas(data ?? [])
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentAccount])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!currentAccount || !currentMember) return
    setSaving(true)
    setError(null)

    const { error } = await supabase.from('recurring_expenses').insert({
      household_id: currentAccount.id,
      created_by: currentMember.user_id,
      paid_by: currentMember.user_id,
      is_shared: false,
      split: 'equal',
      category_id: categoryId || null,
      name: name.trim(),
      amount: Number(amount),
      day_of_month: Number(day),
      installments_total: modo === 'cuotas' ? Number(cuotas) : null,
      next_month: `${desde}-01`,
    })

    setSaving(false)
    if (error) {
      setError(error.message)
      return
    }
    setName('')
    setAmount('')
    setMostrarForm(false)
    load()
  }

  const handleDelete = async (regla: RecurringExpense) => {
    if (!window.confirm(`¿Eliminar "${regla.name}"? Los gastos ya creados se mantienen.`)) return
    await supabase.from('recurring_expenses').delete().eq('id', regla.id)
    load()
  }

  const toggle = async (regla: RecurringExpense) => {
    await supabase
      .from('recurring_expenses')
      .update({ is_active: !regla.is_active })
      .eq('id', regla.id)
    load()
  }

  return (
    <div className="flex flex-col gap-4 p-4 pb-6">
      <button
        onClick={() => navigate('/gastos')}
        className="self-start text-sm text-[var(--tinta-suave)]"
      >
        ‹ Gastos
      </button>

      <div>
        <h1 className="text-xl font-semibold">Gastos recurrentes</h1>
        <p className="text-sm text-[var(--tinta-suave)]">
          Se agregan solos cada mes a {currentAccount?.name}. Sirve para membresías y para compras
          en cuotas.
        </p>
      </div>

      {!mostrarForm && (
        <button
          onClick={() => setMostrarForm(true)}
          className="rounded-lg bg-[var(--naranjo)] px-4 py-3 font-medium text-[var(--sobre-naranjo)]"
        >
          + Agregar recurrente
        </button>
      )}

      {mostrarForm && (
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-4"
        >
          <div className="flex overflow-hidden rounded-lg border border-[var(--borde-fuerte)]">
            <button
              type="button"
              onClick={() => setModo('membresia')}
              className={`flex-1 px-3 py-2 text-sm ${modo === 'membresia' ? 'bg-[var(--naranjo)] text-[var(--sobre-naranjo)]' : ''}`}
            >
              Membresía
            </button>
            <button
              type="button"
              onClick={() => setModo('cuotas')}
              className={`flex-1 px-3 py-2 text-sm ${modo === 'cuotas' ? 'bg-[var(--naranjo)] text-[var(--sobre-naranjo)]' : ''}`}
            >
              En cuotas
            </button>
          </div>

          <input
            required
            placeholder={modo === 'cuotas' ? 'Ej. Notebook' : 'Ej. Netflix'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={fieldClass}
          />
          <input
            required
            type="number"
            inputMode="numeric"
            min={1}
            placeholder={modo === 'cuotas' ? 'Valor de cada cuota' : 'Monto mensual'}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={fieldClass}
          />
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className={fieldClass}
          >
            <option value="">Sin categoría (quedará por clasificar)</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {modo === 'cuotas' && (
            <label className="flex items-center justify-between gap-3 text-sm">
              Cuotas
              <input
                required
                type="number"
                min={2}
                max={48}
                value={cuotas}
                onChange={(e) => setCuotas(e.target.value)}
                className={`${fieldClass} w-24`}
              />
            </label>
          )}

          <label className="flex items-center justify-between gap-3 text-sm">
            Día del mes
            <input
              required
              type="number"
              min={1}
              max={28}
              value={day}
              onChange={(e) => setDay(e.target.value)}
              className={`${fieldClass} w-24`}
            />
          </label>

          <label className="flex items-center justify-between gap-3 text-sm">
            Empieza en
            <input
              required
              type="month"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              className={`${fieldClass} w-44`}
            />
          </label>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMostrarForm(false)}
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
          <p className="text-xs text-[var(--tinta-suave)]">
            El día 1 al 28 para que exista en todos los meses. El primer cobro se crea cuando llegue
            esa fecha.
          </p>
        </form>
      )}

      <div className="flex flex-col gap-2">
        {reglas.length === 0 && !mostrarForm && (
          <p className="text-sm text-[var(--tinta-suave)]">No tienes gastos recurrentes todavía.</p>
        )}
        {reglas.map((r) => (
          <div
            key={r.id}
            className="flex items-start justify-between gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-4 py-3"
          >
            <div className="min-w-0">
              <p
                className={`text-sm font-medium ${r.is_active ? '' : 'text-[var(--tinta-suave)] line-through'}`}
              >
                {r.name}
              </p>
              <p className="flex items-center gap-1 text-xs text-[var(--tinta-suave)]">
                <CalendarSync size={12} strokeWidth={2} className="shrink-0" />
                {r.installments_total
                  ? `Cuota ${r.installments_done}/${r.installments_total}`
                  : 'Cada mes'}
                {' · día '}
                {r.day_of_month}
                {r.is_active && ` · próximo ${monthLabel(r.next_month)}`}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-sm font-medium">{formatCLP(Number(r.amount))}</span>
              <button
                onClick={() => toggle(r)}
                className="text-xs text-[var(--tinta-suave)] underline"
              >
                {r.is_active ? 'Pausar' : 'Reanudar'}
              </button>
              <button onClick={() => handleDelete(r)} aria-label="Eliminar">
                <Trash2 size={14} strokeWidth={1.75} className="text-[var(--rojo-texto)]" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {error && <p className="text-sm text-[var(--rojo-texto)]">{error}</p>}
    </div>
  )
}
