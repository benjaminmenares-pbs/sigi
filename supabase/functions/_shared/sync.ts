import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { gmailGet, GoogleAuthError, refreshAccessToken } from './google.ts'
import {
  extractBodyText,
  merchantKey,
  parseBancoChileText,
  suggestCategoryName,
} from './bancochile.ts'

const GMAIL_QUERY = 'from:enviodigital@bancochile.cl subject:"Compra con Tarjeta"'
const OVERLAP_MS = 10 * 60 * 1000
const MAX_PAGES = 5
const FETCH_CHUNK = 5
const IN_CHUNK = 100

interface MessageList {
  messages?: { id: string }[]
  nextPageToken?: string
}

interface GmailMessage {
  id: string
  payload: Parameters<typeof extractBodyText>[0]
}

export interface SyncOutcome {
  status: 'ok' | 'not_connected' | 'reauth_required' | 'error'
  imported?: number
  unparsed?: number
  /** Compras que caían en un mes ya cerrado y no se importaron. */
  skippedClosed?: number
  detail?: string
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size))
  return chunks
}

export interface SyncOptions {
  /** Importación puntual de un rango (YYYY-MM-DD, ambos inclusive). No mueve el cursor. */
  from?: string
  to?: string
}

function gmailDate(isoDate: string, addDays = 0): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + addDays)
  return date.toISOString().slice(0, 10).replace(/-/g, '/')
}

export async function syncConnection(
  admin: SupabaseClient,
  // deno-lint-ignore no-explicit-any
  connection: any,
  options: SyncOptions = {},
): Promise<SyncOutcome> {
  const { data: secret } = await admin
    .from('email_connection_secrets')
    .select('refresh_token')
    .eq('connection_id', connection.id)
    .maybeSingle()
  if (!secret) return { status: 'reauth_required' }

  const markError = (message: string) =>
    admin.from('email_connections').update({ last_error: message }).eq('id', connection.id)

  try {
    const accessToken = await refreshAccessToken(secret.refresh_token)

    const runStartedAt = new Date()
    const isRangeImport = Boolean(options.from && options.to)
    const since = new Date(
      new Date(connection.last_synced_at ?? runStartedAt).getTime() - OVERLAP_MS,
    )
    // `before:` en Gmail excluye el día indicado, así que se corre uno para incluir el final.
    const query = isRangeImport
      ? `${GMAIL_QUERY} after:${gmailDate(options.from!)} before:${gmailDate(options.to!, 1)}`
      : `${GMAIL_QUERY} after:${Math.floor(since.getTime() / 1000)}`

    const ids: string[] = []
    let pageToken: string | undefined
    for (let page = 0; page < MAX_PAGES; page++) {
      const params = new URLSearchParams({ q: query, maxResults: '100' })
      if (pageToken) params.set('pageToken', pageToken)
      const list = await gmailGet<MessageList>(`/messages?${params}`, accessToken)
      ids.push(...(list.messages ?? []).map((m) => m.id))
      pageToken = list.nextPageToken
      if (!pageToken) break
    }

    // Las cuentas del usuario: una compra ya importada puede haber sido movida a otra,
    // así que el control de duplicados mira todas y no solo la cuenta por defecto.
    const { data: memberships } = await admin
      .from('household_members')
      .select('household_id')
      .eq('user_id', connection.user_id)
    const accountIds = (memberships ?? []).map((m) => m.household_id)
    if (!accountIds.includes(connection.target_account_id)) {
      accountIds.push(connection.target_account_id)
    }

    const known = new Set<string>()
    for (const idsChunk of chunk(ids, IN_CHUNK)) {
      const { data } = await admin
        .from('expenses')
        .select('raw_email_id')
        .in('household_id', accountIds)
        .in('raw_email_id', idsChunk)
      for (const row of data ?? []) known.add(row.raw_email_id)
    }
    const newIds = ids.filter((id) => !known.has(id))

    const [{ data: categories }, { data: categoryRules }, { data: accountRules }] =
      await Promise.all([
        admin.from('categories').select('id, name, household_id').in('household_id', accountIds),
        admin
          .from('merchant_category_rules')
          .select('household_id, merchant_pattern, category_id')
          .in('household_id', accountIds),
        admin
          .from('merchant_account_rules')
          .select('merchant_pattern, account_id')
          .eq('user_id', connection.user_id),
      ])

    const categoryByAccountAndName = new Map(
      (categories ?? []).map((c) => [`${c.household_id}|${c.name.toLowerCase()}`, c.id]),
    )
    const categoryRuleByKey = new Map(
      (categoryRules ?? []).map((r) => [`${r.household_id}|${r.merchant_pattern}`, r.category_id]),
    )
    const accountRuleByKey = new Map(
      (accountRules ?? []).map((r) => [r.merchant_pattern, r.account_id]),
    )

    const suggestAccount = (merchant: string): string => {
      const learned = accountRuleByKey.get(merchantKey(merchant))
      return learned && accountIds.includes(learned) ? learned : connection.target_account_id
    }

    const suggestCategory = (merchant: string, accountId: string): string | null => {
      const learned = categoryRuleByKey.get(`${accountId}|${merchantKey(merchant)}`)
      if (learned) return learned
      const name = suggestCategoryName(merchant)
      return name
        ? (categoryByAccountAndName.get(`${accountId}|${name.toLowerCase()}`) ?? null)
        : null
    }

    const rows = []
    let unparsed = 0
    for (const idsChunk of chunk(newIds, FETCH_CHUNK)) {
      const messages = await Promise.all(
        idsChunk.map((id) => gmailGet<GmailMessage>(`/messages/${id}?format=full`, accessToken)),
      )
      for (const message of messages) {
        const parsed = parseBancoChileText(extractBodyText(message.payload))
        if (!parsed) {
          unparsed++
          continue
        }
        const accountId = suggestAccount(parsed.merchant)
        rows.push({
          household_id: accountId,
          created_by: connection.user_id,
          paid_by: connection.user_id,
          is_shared: false,
          category_id: null,
          suggested_category_id: suggestCategory(parsed.merchant, accountId),
          amount: parsed.amount,
          currency: parsed.currency,
          merchant: parsed.merchant,
          description: `Tarjeta ****${parsed.cardLast4}`,
          expense_date: parsed.expenseDate,
          source: 'bank_email',
          status: 'pending',
          raw_email_id: message.id,
        })
      }
    }

    // Un mes cerrado no admite gastos nuevos: la base los rechaza con un trigger y, como acá
    // se insertan todos juntos, una sola compra de un mes cerrado voltearía la tanda entera.
    // Se dejan fuera antes de insertar. Pasa sobre todo al cambiar de mes: se cierra octubre
    // el 2 de noviembre y la sincronización todavía trae compras del 31.
    const { data: cierres } = await admin
      .from('month_closures')
      .select('household_id, month')
      .in('household_id', accountIds)
    const mesesCerrados = new Set(
      (cierres ?? []).map((c) => `${c.household_id}|${String(c.month).slice(0, 7)}`),
    )
    const enMesCerrado = (row: { household_id: string; expense_date: string }) =>
      mesesCerrados.has(`${row.household_id}|${row.expense_date.slice(0, 7)}`)

    const importables = rows.filter((row) => !enMesCerrado(row))
    const omitidos = rows.length - importables.length

    if (importables.length > 0) {
      const { error } = await admin
        .from('expenses')
        .upsert(importables, { onConflict: 'household_id,raw_email_id', ignoreDuplicates: true })
      if (error) throw new Error(error.message)
    }

    // Una importación de rango mira hacia atrás: mover el cursor saltaría correos nuevos.
    await admin
      .from('email_connections')
      .update(
        isRangeImport
          ? { last_error: null }
          : { last_synced_at: runStartedAt.toISOString(), last_error: null },
      )
      .eq('id', connection.id)
    return { status: 'ok', imported: importables.length, unparsed, skippedClosed: omitidos }
  } catch (error) {
    if (error instanceof GoogleAuthError) {
      const needsReauth =
        error.code === 'invalid_grant' || error.code === 'gmail_401' || error.code === 'gmail_403'
      await markError(needsReauth ? 'reauth_required' : error.code)
      return { status: needsReauth ? 'reauth_required' : 'error', detail: error.code }
    }
    const message = error instanceof Error ? error.message : 'unexpected'
    await markError(message)
    return { status: 'error', detail: message }
  }
}
