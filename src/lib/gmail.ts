import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined
const PENDING_KEY = 'gmailConnectPending'
const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly'

export interface GmailConnection {
  id: string
  email: string
  target_account_id: string
  last_synced_at: string | null
  last_error: string | null
}

export interface SyncResult {
  status: 'ok' | 'not_connected' | 'reauth_required' | 'error'
  imported?: number
  unparsed?: number
}

interface PendingConnect {
  state: string
  targetAccountId: string
  backfillDays: number
}

export const isGmailConfigured = () => Boolean(GOOGLE_CLIENT_ID)

const redirectUri = () => `${window.location.origin}/oauth/gmail`

async function invoke<T>(name: string, body?: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(name, { body })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = await error.context.json().catch(() => null)
      throw new Error(payload?.error ?? payload?.detail ?? error.message)
    }
    throw error
  }
  return data as T
}

export function startGmailConnect(targetAccountId: string, backfillDays: number) {
  const state = crypto.randomUUID()
  const pending: PendingConnect = { state, targetAccountId, backfillDays }
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending))

  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID ?? '',
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: GMAIL_SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    state,
  })
  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params}`)
}

export function readPendingConnect(): PendingConnect | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY)
    return raw ? (JSON.parse(raw) as PendingConnect) : null
  } catch {
    return null
  }
}

export function clearPendingConnect() {
  sessionStorage.removeItem(PENDING_KEY)
}

export function completeGmailConnect(code: string, pending: PendingConnect) {
  return invoke<{ email: string }>('gmail-oauth', {
    action: 'connect',
    code,
    redirect_uri: redirectUri(),
    target_account_id: pending.targetAccountId,
    backfill_days: pending.backfillDays,
  })
}

export function disconnectGmail() {
  return invoke<{ ok: true }>('gmail-oauth', { action: 'disconnect' })
}

export async function syncGmail(range?: { from: string; to: string }): Promise<SyncResult> {
  const result = await invoke<SyncResult>('gmail-sync', range)
  if (result.status === 'ok' && (result.imported ?? 0) > 0) {
    window.dispatchEvent(new Event('expenses-changed'))
  }
  return result
}

export async function fetchGmailConnection(): Promise<GmailConnection | null> {
  const { data } = await supabase
    .from('email_connections')
    .select('id, email, target_account_id, last_synced_at, last_error')
    .eq('provider', 'gmail')
    .maybeSingle()
  return data ?? null
}
