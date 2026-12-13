import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Mic, Trash2, TriangleAlert } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { useAccount } from '../contexts/AccountContext'
import { parseDictation } from '../lib/dictation'
import { parseWithClaude, type RemoteExpense } from '../lib/dictationRemote'
import { formatCLP } from '../lib/format'
import { merchantKey, suggestCategoryName } from '../../supabase/functions/_shared/bancochile.ts'

const EJEMPLO = 'Hoy gasté 5 mil en el metro, 12 lucas en el almuerzo y 30 mil en el supermercado'

const fieldClass =
  'rounded-lg border border-[var(--borde-fuerte)] px-3 py-2 text-sm outline-none focus:border-[var(--naranjo)] bg-[var(--superficie)]'

export default function Dictate() {
  const { session } = useAuth()
  const { currentAccount, categories } = useAccount()
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [draft, setDraft] = useState<RemoteExpense[] | null>(null)
  const [parsing, setParsing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const localFallback = (reason: string) => {
    const parsed = parseDictation(text).map((e) => ({
      ...e,
      accountId: null,
      categoryId: null,
      split: 'equal' as const,
    }))
    setNotice(reason)
    setError(parsed.length === 0 ? 'No encontré montos en lo que dictaste. Revisa el texto.' : null)
    setDraft(parsed.length > 0 ? parsed : null)
  }

  const handleParse = async () => {
    setParsing(true)
    setError(null)
    setNotice(null)
    try {
      const parsed = await parseWithClaude(text)
      if (parsed.length === 0) {
        setError('No encontré gastos en lo que dictaste. Revisa el texto.')
        setDraft(null)
      } else {
        setDraft(parsed)
      }
    } catch (e) {
      const code = e instanceof Error ? e.message : ''
      localFallback(
        code === 'missing_api_key' || code === 'bad_api_key'
          ? 'Falta configurar la llave de Claude, así que usé el modo simple.'
          : 'No pude usar Claude en este momento, así que usé el modo simple.',
      )
    }
    setParsing(false)
  }

  const update = (index: number, patch: Partial<RemoteExpense>) =>
    setDraft((d) => d && d.map((e, i) => (i === index ? { ...e, ...patch } : e)))

  const remove = (index: number) => setDraft((d) => d && d.filter((_, i) => i !== index))

  const handleSave = async () => {
    if (!draft || !currentAccount || !session) return
    setSaving(true)
    setError(null)

    // Las mismas reglas aprendidas que usan los gastos del banco.
    const [{ data: categoryRules }, { data: accountRules }] = await Promise.all([
      supabase
        .from('merchant_category_rules')
        .select('merchant_pattern, category_id')
        .eq('household_id', currentAccount.id),
      supabase
        .from('merchant_account_rules')
        .select('merchant_pattern, account_id')
        .eq('user_id', session.user.id),
    ])
    const categoryByPattern = new Map(
      (categoryRules ?? []).map((r) => [r.merchant_pattern, r.category_id]),
    )
    const accountByPattern = new Map(
      (accountRules ?? []).map((r) => [r.merchant_pattern, r.account_id]),
    )
    const categoryByName = new Map(categories.map((c) => [c.name.toLowerCase(), c.id]))

    const rows = draft.map((e) => {
      const key = merchantKey(e.name)
      const byKeyword = suggestCategoryName(e.name)
      return {
        household_id: e.accountId ?? accountByPattern.get(key) ?? currentAccount.id,
        created_by: session.user.id,
        paid_by: session.user.id,
        is_shared: false,
        split: e.split,
        category_id: null,
        suggested_category_id:
          e.categoryId ??
          categoryByPattern.get(key) ??
          (byKeyword ? (categoryByName.get(byKeyword.toLowerCase()) ?? null) : null),
        amount: e.amount,
        currency: 'CLP',
        merchant: e.name,
        description: 'Dictado',
        expense_date: e.date,
        source: 'manual' as const,
        status: 'pending' as const,
      }
    })

    const { error } = await supabase.from('expenses').insert(rows)
    setSaving(false)
    if (error) {
      setError(error.message)
      return
    }
    window.dispatchEvent(new Event('expenses-changed'))
    navigate('/pendientes')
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
        <h1 className="text-xl font-semibold">Dictar gastos</h1>
        <p className="text-sm text-[var(--tinta-suave)]">
          Toca el micrófono del teclado y cuenta tus gastos del día de corrido. Después los revisas
          antes de guardar.
        </p>
      </div>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        placeholder={EJEMPLO}
        className={`${fieldClass} text-base`}
      />

      <button
        onClick={handleParse}
        disabled={!text.trim() || parsing}
        className="flex items-center justify-center gap-2 rounded-lg bg-[var(--naranjo)] px-4 py-3 font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
      >
        <Mic size={18} strokeWidth={1.75} />
        {parsing ? 'Interpretando...' : 'Revisar lo dictado'}
      </button>

      {draft && (
        <>
          <h2 className="text-sm font-semibold text-[var(--tinta-suave)]">
            {draft.length} {draft.length === 1 ? 'gasto encontrado' : 'gastos encontrados'}
          </h2>

          <div className="flex flex-col gap-2">
            {draft.map((item, i) => (
              <div
                key={i}
                className="flex flex-col gap-2 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-3"
              >
                <div className="flex gap-2">
                  <input
                    value={item.name}
                    onChange={(e) => update(i, { name: e.target.value })}
                    className={`${fieldClass} flex-1`}
                  />
                  <button
                    onClick={() => remove(i)}
                    className="rounded-lg border border-[var(--borde-fuerte)] px-2"
                    aria-label="Quitar"
                  >
                    <Trash2 size={16} strokeWidth={1.75} className="text-[var(--rojo-texto)]" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    inputMode="numeric"
                    value={item.amount}
                    onChange={(e) => update(i, { amount: Number(e.target.value) })}
                    className={`${fieldClass} w-32`}
                  />
                  <input
                    type="date"
                    value={item.date}
                    onChange={(e) => update(i, { date: e.target.value })}
                    className={`${fieldClass} flex-1`}
                  />
                </div>
                {item.ambiguousAmount && (
                  <p className="flex items-center gap-2 text-xs text-[var(--amarillo-texto)]">
                    <TriangleAlert size={14} strokeWidth={2} className="shrink-0" />
                    Dijiste un número sin unidad: ¿son {formatCLP(item.amount)} o{' '}
                    {formatCLP(item.amount * 1000)}?
                  </p>
                )}
              </div>
            ))}
          </div>

          <button
            onClick={handleSave}
            disabled={saving || draft.length === 0}
            className="rounded-lg bg-[var(--naranjo)] px-4 py-3 font-medium text-[var(--sobre-naranjo)] disabled:opacity-50"
          >
            {saving ? 'Guardando...' : `Agregar ${draft.length} a por clasificar`}
          </button>
        </>
      )}

      {notice && <p className="text-xs text-[var(--amarillo-texto)]">{notice}</p>}
      {error && <p className="text-sm text-[var(--rojo-texto)]">{error}</p>}
    </div>
  )
}
