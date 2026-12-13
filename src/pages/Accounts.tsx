import { useEffect, useState, type FormEvent } from 'react'
import { ChevronDown, ChevronUp, House, Plus, User } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAccount } from '../contexts/AccountContext'
import { formatCLP, monthKey } from '../lib/format'
import type { Account, AccountMember } from '../types'

const fieldClass =
  'rounded-lg border border-[var(--borde-fuerte)] px-3 py-2 text-sm outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]'

export default function Accounts() {
  const { accounts, currentAccount, switchAccount, refresh } = useAccount()
  const navigate = useNavigate()
  const [totals, setTotals] = useState<Record<string, number>>({})
  const [expandedId, setExpandedId] = useState<string | null>(null)

  useEffect(() => {
    if (accounts.length === 0) return
    const month = monthKey(new Date())
    const end = monthKey(
      new Date(new Date(`${month}T00:00:00`).setMonth(new Date().getMonth() + 1)),
    )

    supabase
      .from('expenses')
      .select('household_id, amount')
      .in(
        'household_id',
        accounts.map((a) => a.id),
      )
      .eq('status', 'categorized')
      .gte('expense_date', month)
      .lt('expense_date', end)
      .then(({ data }) => {
        const map: Record<string, number> = {}
        for (const row of data ?? []) {
          map[row.household_id] = (map[row.household_id] ?? 0) + Number(row.amount)
        }
        setTotals(map)
      })
  }, [accounts])

  const handleSelect = (accountId: string) => {
    switchAccount(accountId)
    navigate('/')
  }

  const compartidas = accounts.filter((a) => a.type === 'shared')
  const personales = accounts.filter((a) => a.type === 'personal')

  const renderAccount = (acc: Account) => (
    <div key={acc.id} className="flex flex-col">
      <div
        className={`flex items-center rounded-xl border bg-[var(--superficie)] ${
          acc.id === currentAccount?.id ? 'border-[var(--naranjo)]' : 'border-[var(--borde)]'
        }`}
      >
        <button
          onClick={() => handleSelect(acc.id)}
          className="flex flex-1 items-center justify-between gap-2 px-4 py-3 text-left"
        >
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-medium">
              {acc.type === 'personal' ? (
                <User size={16} strokeWidth={1.75} className="shrink-0 text-[var(--tinta-suave)]" />
              ) : (
                <House
                  size={16}
                  strokeWidth={1.75}
                  className="shrink-0 text-[var(--tinta-suave)]"
                />
              )}
              <span className="truncate">{acc.name}</span>
            </p>
            {acc.id === currentAccount?.id && (
              <p className="text-xs text-[var(--tinta-suave)]">Viendo ahora</p>
            )}
          </div>
          <span className="shrink-0 text-sm font-medium">{formatCLP(totals[acc.id] ?? 0)}</span>
        </button>
        <button
          onClick={() => setExpandedId(expandedId === acc.id ? null : acc.id)}
          className="px-3 py-3 text-[var(--tinta-suave)]"
          aria-label={`Opciones de ${acc.name}`}
        >
          {expandedId === acc.id ? (
            <ChevronUp size={18} strokeWidth={1.75} />
          ) : (
            <ChevronDown size={18} strokeWidth={1.75} />
          )}
        </button>
      </div>
      {expandedId === acc.id && <AccountDetails account={acc} />}
    </div>
  )

  return (
    <div className="flex flex-col gap-6 p-4 pb-6">
      <div>
        <h1 className="text-xl font-semibold">Tus cuentas</h1>
        <p className="text-sm text-[var(--tinta-suave)]">
          Cada cuenta lleva sus propios gastos, categorías y presupuestos. Toca una para verla.
        </p>
      </div>

      {compartidas.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-[var(--tinta-suave)]">Compartidas</h2>
          {compartidas.map(renderAccount)}
        </section>
      )}

      {personales.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-[var(--tinta-suave)]">Personales</h2>
          {personales.map(renderAccount)}
        </section>
      )}

      <AddAccount
        onDone={async (newId) => {
          await refresh()
          switchAccount(newId)
          navigate('/')
        }}
      />
    </div>
  )
}

function AddAccount({ onDone }: { onDone: (accountId: string) => Promise<void> }) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'create' | 'join'>('create')
  const [name, setName] = useState('')
  const [type, setType] = useState<'shared' | 'personal'>('shared')
  const [inviteCode, setInviteCode] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    const { data, error } = await supabase.rpc('create_account', {
      p_name: name.trim(),
      p_type: type,
    })
    setSaving(false)
    if (error) {
      setError(error.message)
      return
    }
    setName('')
    setOpen(false)
    await onDone(data as string)
  }

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    const { data, error } = await supabase.rpc('join_account', {
      p_invite_code: inviteCode.trim(),
    })
    setSaving(false)
    if (error) {
      setError(error.message)
      return
    }
    setInviteCode('')
    setOpen(false)
    await onDone(data as string)
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--borde-fuerte)] px-4 py-3 text-sm font-medium"
      >
        <Plus size={16} strokeWidth={2} />
        Agregar una cuenta
      </button>
    )
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-4">
      <div className="flex overflow-hidden rounded-lg border border-[var(--borde-fuerte)]">
        <button
          onClick={() => setMode('create')}
          className={`flex-1 px-3 py-2 text-sm font-medium ${
            mode === 'create' ? 'bg-[var(--naranjo)] text-[var(--sobre-naranjo)]' : ''
          }`}
        >
          Crear nueva
        </button>
        <button
          onClick={() => setMode('join')}
          className={`flex-1 px-3 py-2 text-sm font-medium ${
            mode === 'join' ? 'bg-[var(--naranjo)] text-[var(--sobre-naranjo)]' : ''
          }`}
        >
          Unirme con código
        </button>
      </div>

      {mode === 'create' ? (
        <form onSubmit={handleCreate} className="flex flex-col gap-3">
          <input
            required
            autoFocus
            placeholder="Nombre de la cuenta (ej. Viaje a Perú)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={fieldClass}
          />
          <div className="flex overflow-hidden rounded-lg border border-[var(--borde-fuerte)]">
            <button
              type="button"
              onClick={() => setType('shared')}
              className={`flex-1 px-3 py-2 text-sm ${
                type === 'shared' ? 'bg-[var(--naranjo)] text-[var(--sobre-naranjo)]' : ''
              }`}
            >
              Compartida
            </button>
            <button
              type="button"
              onClick={() => setType('personal')}
              className={`flex-1 px-3 py-2 text-sm ${
                type === 'personal' ? 'bg-[var(--naranjo)] text-[var(--sobre-naranjo)]' : ''
              }`}
            >
              Personal
            </button>
          </div>
          <p className="text-xs text-[var(--tinta-suave)]">
            {type === 'shared'
              ? 'Tiene código de invitación, divide los gastos entre los miembros y calcula quién le debe a quién.'
              : 'Solo tuya. Nadie más la ve ni se puede unir con un código.'}
          </p>
          <FormActions saving={saving} onCancel={() => setOpen(false)} label="Crear cuenta" />
        </form>
      ) : (
        <form onSubmit={handleJoin} className="flex flex-col gap-3">
          <input
            required
            autoFocus
            placeholder="Código de invitación"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            className={`${fieldClass} uppercase`}
          />
          <p className="text-xs text-[var(--tinta-suave)]">
            Pídeselo a quien ya está en la cuenta: le aparece en esta misma pantalla.
          </p>
          <FormActions saving={saving} onCancel={() => setOpen(false)} label="Unirme" />
        </form>
      )}

      {error && <p className="text-sm text-[var(--rojo-texto)]">{error}</p>}
    </section>
  )
}

function FormActions({
  saving,
  onCancel,
  label,
}: {
  saving: boolean
  onCancel: () => void
  label: string
}) {
  return (
    <div className="flex gap-2">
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
        {saving ? 'Guardando...' : label}
      </button>
    </div>
  )
}

function AccountDetails({ account }: { account: Account }) {
  const { refresh } = useAccount()
  const [members, setMembers] = useState<AccountMember[]>([])
  const [name, setName] = useState(account.name)
  const [savingName, setSavingName] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('household_members')
      .select('*')
      .eq('household_id', account.id)
      .then(({ data }) => setMembers(data ?? []))
  }, [account.id])

  const handleRename = async (e: FormEvent) => {
    e.preventDefault()
    setSavingName(true)
    setError(null)
    const { error } = await supabase.rpc('rename_account', {
      p_account_id: account.id,
      p_name: name.trim(),
    })
    setSavingName(false)
    if (error) setError(error.message)
    else await refresh()
  }

  const handleCopy = async () => {
    await navigator.clipboard.writeText(account.invite_code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="mt-1 flex flex-col gap-4 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-4">
      <form onSubmit={handleRename} className="flex flex-col gap-2">
        <label className="text-xs font-medium">Nombre de la cuenta</label>
        <div className="flex gap-2">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={`flex-1 ${fieldClass}`}
          />
          <button
            type="submit"
            disabled={savingName || name.trim() === account.name}
            className="rounded-lg bg-[var(--naranjo)] px-3 py-2 text-sm font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
          >
            {savingName ? '...' : 'Guardar'}
          </button>
        </div>
      </form>

      {account.type === 'shared' && (
        <>
          <div>
            <p className="mb-1 text-xs font-medium">Miembros ({members.length})</p>
            <ul className="flex flex-col gap-1 text-sm">
              {members.map((m) => (
                <li key={m.id}>· {m.display_name}</li>
              ))}
            </ul>
          </div>

          <div>
            <p className="mb-1 text-xs font-medium">Código de invitación</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 rounded-lg bg-[var(--superficie-hundida)] px-3 py-2 text-center text-lg font-semibold tracking-widest">
                {account.invite_code}
              </code>
              <button
                onClick={handleCopy}
                className="rounded-lg border border-[var(--borde-fuerte)] px-3 py-2 text-sm"
              >
                {copied ? '¡Copiado!' : 'Copiar'}
              </button>
            </div>
          </div>
        </>
      )}

      {error && <p className="text-sm text-[var(--rojo-texto)]">{error}</p>}
    </div>
  )
}
