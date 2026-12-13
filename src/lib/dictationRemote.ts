import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { DictatedExpense } from './dictation'
import type { ExpenseSplit } from '../types'

export interface RemoteExpense extends DictatedExpense {
  accountId: string | null
  categoryId: string | null
  split: ExpenseSplit
}

interface ApiExpense {
  amount: number
  name: string
  date: string
  accountId: string | null
  categoryId: string | null
  split: ExpenseSplit
  uncertain: boolean
}

/**
 * Interpreta el dictado con Claude. Lanza un Error con un código conocido
 * (missing_api_key, bad_api_key, rate_limited...) para que la pantalla decida
 * si cae al intérprete local.
 */
export async function parseWithClaude(text: string): Promise<RemoteExpense[]> {
  const { data, error } = await supabase.functions.invoke<{ expenses: ApiExpense[] }>(
    'parse-dictation',
    { body: { text } },
  )

  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = await error.context.json().catch(() => null)
      throw new Error(payload?.error ?? error.message)
    }
    throw error
  }

  return (data?.expenses ?? []).map((e) => ({
    amount: e.amount,
    name: e.name,
    date: e.date,
    ambiguousAmount: e.uncertain,
    accountId: e.accountId,
    categoryId: e.categoryId,
    split: e.split ?? 'equal',
  }))
}
