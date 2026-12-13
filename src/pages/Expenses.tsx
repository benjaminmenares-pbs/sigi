import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Inbox, ChevronRight, Lock, Mic, CalendarSync, Search } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAccount } from '../contexts/AccountContext'
import { useAuth } from '../contexts/AuthContext'
import { formatCLP, formatMoney, monthKey } from '../lib/format'
import MonthPicker from '../components/MonthPicker'
import ExpenseForm from '../components/ExpenseForm'
import type { Expense } from '../types'

// La categoría se lleva más ancho que la persona porque sus nombres son más largos.
const selectClass =
  'min-w-0 rounded-lg border border-[var(--borde-fuerte)] bg-[var(--superficie)] px-3 py-2 text-sm outline-none focus:border-[var(--naranjo)]'

export default function Expenses() {
  const { currentAccount, categories, members, accounts, tieneAcceso } = useAccount()
  const { session } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [pendingCount, setPendingCount] = useState(0)
  const [month, setMonth] = useState(
    () => (location.state as { month?: string })?.month ?? monthKey(new Date()),
  )
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState<'list' | 'create' | { edit: Expense }>('list')
  const [filtroCategoria, setFiltroCategoria] = useState('')
  const [filtroPersona, setFiltroPersona] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [mesCerrado, setMesCerrado] = useState(false)

  const load = async () => {
    if (!currentAccount) return
    setLoading(true)
    const end = monthKey(
      new Date(
        new Date(`${month}T00:00:00`).setMonth(new Date(`${month}T00:00:00`).getMonth() + 1),
      ),
    )
    const { data } = await supabase
      .from('expenses')
      .select('*')
      .eq('household_id', currentAccount.id)
      .eq('status', 'categorized')
      .gte('expense_date', month)
      .lt('expense_date', end)
      .order('expense_date', { ascending: false })
    setExpenses(data ?? [])
    setLoading(false)

    // Si venimos desde el Resumen pidiendo un gasto puntual, se abre para editar.
    const pedido = (location.state as { editId?: string } | null)?.editId
    if (pedido) {
      const encontrado = (data ?? []).find((x) => x.id === pedido)
      if (encontrado) setMode({ edit: encontrado })
    }

    if (session && accounts.length > 0) {
      const { count } = await supabase
        .from('expenses')
        .select('id', { count: 'exact', head: true })
        .in(
          'household_id',
          accounts.map((a) => a.id),
        )
        .eq('status', 'pending')
        .eq('created_by', session.user.id)
      setPendingCount(count ?? 0)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentAccount, month])

  // Las categorías y las personas son de cada cuenta: al cambiarse, los filtros ya no aplican.
  useEffect(() => {
    setFiltroCategoria('')
    setFiltroPersona('')
    setBusqueda('')
  }, [currentAccount?.id])

  useEffect(() => {
    if (!currentAccount) return
    supabase
      .from('month_closures')
      .select('id')
      .eq('household_id', currentAccount.id)
      .eq('month', month)
      .maybeSingle()
      .then(({ data }) => setMesCerrado(Boolean(data)))
  }, [currentAccount, month])

  const mostrarFiltroPersona = currentAccount?.type === 'shared' && members.length > 1
  const hayFiltro = filtroCategoria !== '' || filtroPersona !== '' || busqueda.trim() !== ''

  const termino = busqueda.trim().toLowerCase()
  const visibles = expenses.filter((exp) => {
    if (filtroCategoria && (exp.category_id ?? 'sin-categoria') !== filtroCategoria) return false
    if (filtroPersona === 'shared' && !exp.is_shared) return false
    if (filtroPersona && filtroPersona !== 'shared') {
      if (exp.is_shared || exp.paid_by !== filtroPersona) return false
    }
    if (termino) {
      const texto = `${exp.merchant ?? ''} ${exp.description ?? ''}`.toLowerCase()
      if (!texto.includes(termino)) return false
    }
    return true
  })
  const totalVisible = visibles.reduce((sum, e) => sum + Number(e.amount), 0)

  const handleDone = () => {
    setMode('list')
    load()
  }

  if (mode === 'create') {
    return (
      <div className="p-4 pb-6">
        <h1 className="mb-4 text-xl font-semibold">Agregar gasto</h1>
        <ExpenseForm onSaved={handleDone} onCancel={() => setMode('list')} />
      </div>
    )
  }

  if (typeof mode === 'object') {
    return (
      <div className="p-4 pb-6">
        <h1 className="mb-4 text-xl font-semibold">Editar gasto</h1>
        <ExpenseForm
          initial={mode.edit}
          onSaved={handleDone}
          onCancel={() => setMode('list')}
          onDeleted={handleDone}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 p-4 pb-6">
      <MonthPicker month={month} onChange={setMonth} />

      <button
        onClick={() => navigate('/pendientes')}
        className="flex items-center gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-4 py-3 text-left"
      >
        <Inbox size={18} strokeWidth={1.75} className="shrink-0 text-[var(--tinta-suave)]" />
        <span className="flex-1 text-sm">Gastos por clasificar</span>
        <span className="text-xs text-[var(--tinta-suave)]">{pendingCount}</span>
        <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-[var(--tinta-suave)]" />
      </button>

      <button
        onClick={() => navigate('/recurrentes')}
        className="flex items-center gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-4 py-3 text-left"
      >
        <CalendarSync size={18} strokeWidth={1.75} className="shrink-0 text-[var(--tinta-suave)]" />
        <span className="flex-1 text-sm">Gastos recurrentes y cuotas</span>
        <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-[var(--tinta-suave)]" />
      </button>

      {tieneAcceso('dictado-ia') && (
        <button
          onClick={() => navigate('/dictar')}
          className="flex items-center gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-4 py-3 text-left"
        >
          <Mic size={18} strokeWidth={1.75} className="shrink-0 text-[var(--tinta-suave)]" />
          <span className="flex-1 text-sm">Dictar gastos del día</span>
          <ChevronRight
            size={16}
            strokeWidth={1.75}
            className="shrink-0 text-[var(--tinta-suave)]"
          />
        </button>
      )}

      {mesCerrado ? (
        <p className="flex items-center gap-2 rounded-lg border border-[var(--borde)] bg-[var(--superficie-hundida)] px-4 py-3 text-sm">
          <Lock size={16} strokeWidth={2} className="shrink-0 text-[var(--tinta-suave)]" />
          <span>
            Mes cerrado. Para agregar o editar gastos, reábrelo desde el Saldo del mes en el
            Resumen.
          </span>
        </p>
      ) : (
        <button
          onClick={() => setMode('create')}
          className="rounded-lg bg-[var(--naranjo)] px-4 py-3 text-center font-medium text-[var(--sobre-naranjo)]"
        >
          + Agregar gasto
        </button>
      )}

      <div className="flex flex-col gap-2">
        <div className="relative">
          <Search
            size={16}
            strokeWidth={1.75}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--tinta-suave)]"
          />
          <input
            type="search"
            placeholder="Buscar por nombre"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full rounded-lg border border-[var(--borde-fuerte)] bg-[var(--superficie)] py-2 pr-3 pl-9 text-sm outline-none focus:border-[var(--naranjo)]"
          />
        </div>

        <div className="flex gap-2">
          <select
            value={filtroCategoria}
            onChange={(e) => setFiltroCategoria(e.target.value)}
            className={`${selectClass} ${mostrarFiltroPersona ? 'flex-[3]' : 'flex-1'}`}
            aria-label="Filtrar por categoría"
          >
            <option value="">Todas las categorías</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            <option value="sin-categoria">Sin categoría</option>
          </select>

          {mostrarFiltroPersona && (
            <select
              value={filtroPersona}
              onChange={(e) => setFiltroPersona(e.target.value)}
              className={`${selectClass} flex-[2]`}
              aria-label="Filtrar por persona"
            >
              <option value="">Todos</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.user_id === session?.user.id ? `${m.display_name} (tú)` : m.display_name}
                </option>
              ))}
              <option value="shared">En conjunto</option>
            </select>
          )}
        </div>

        {hayFiltro && (
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--tinta-suave)]">
            <span>
              {visibles.length} {visibles.length === 1 ? 'gasto' : 'gastos'} ·{' '}
              <span className="font-medium text-[var(--tinta)]">{formatCLP(totalVisible)}</span>
            </span>
            <button
              onClick={() => {
                setFiltroCategoria('')
                setFiltroPersona('')
                setBusqueda('')
              }}
              className="underline"
            >
              Limpiar filtros
            </button>
          </div>
        )}

        {loading && <p className="text-sm text-[var(--tinta-suave)]">Cargando...</p>}
        {!loading && expenses.length === 0 && (
          <p className="text-sm text-[var(--tinta-suave)]">Sin gastos este mes.</p>
        )}
        {!loading && expenses.length > 0 && visibles.length === 0 && (
          <p className="text-sm text-[var(--tinta-suave)]">Ningún gasto calza con el filtro.</p>
        )}
        {visibles.map((exp) => {
          const category = categories.find((c) => c.id === exp.category_id)
          const payer = exp.is_shared
            ? 'En conjunto'
            : (members.find((m) => m.user_id === exp.paid_by)?.display_name ?? '—')
          return (
            <button
              key={exp.id}
              onClick={() => setMode({ edit: exp })}
              className="flex items-center justify-between rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-4 py-3 text-left"
            >
              <div>
                <p className="text-sm font-medium">{exp.merchant || category?.name || 'Gasto'}</p>
                <p className="text-xs text-[var(--tinta-suave)]">
                  {exp.expense_date} · {category?.name ?? 'Sin categoría'} · {payer}
                  {exp.status === 'pending' ? ' · Pendiente' : ''}
                </p>
              </div>
              <span className="font-medium">{formatMoney(exp.amount, exp.currency)}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
