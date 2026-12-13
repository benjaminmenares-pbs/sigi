import { adminClient, authenticate, corsHeaders, json, tieneAcceso } from '../_shared/http.ts'
import { exchangeCode, gmailGet, GoogleAuthError, revokeToken } from '../_shared/google.ts'

interface ConnectBody {
  action?: 'connect' | 'disconnect'
  code?: string
  redirect_uri?: string
  target_account_id?: string
  backfill_days?: number
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const auth = await authenticate(req)
  if (!auth) return json({ error: 'unauthorized' }, 401)

  // La app de Google esta en modo prueba: solo funciona para los usuarios autorizados ahi.
  if (!(await tieneAcceso(auth.user.id, 'gmail'))) return json({ error: 'sin_acceso' }, 403)

  const body: ConnectBody = await req.json().catch(() => ({}))
  const admin = adminClient()

  if (body.action === 'disconnect') {
    const { data: connection } = await admin
      .from('email_connections')
      .select('id')
      .eq('user_id', auth.user.id)
      .eq('provider', 'gmail')
      .maybeSingle()

    if (connection) {
      const { data: secret } = await admin
        .from('email_connection_secrets')
        .select('refresh_token')
        .eq('connection_id', connection.id)
        .maybeSingle()
      if (secret) await revokeToken(secret.refresh_token).catch(() => {})
      await admin.from('email_connections').delete().eq('id', connection.id)
    }
    return json({ ok: true })
  }

  const { code, redirect_uri, target_account_id } = body
  if (!code || !redirect_uri || !target_account_id) return json({ error: 'missing_params' }, 400)

  const { data: membership } = await auth.client
    .from('household_members')
    .select('id')
    .eq('household_id', target_account_id)
    .eq('user_id', auth.user.id)
    .maybeSingle()
  if (!membership) return json({ error: 'invalid_account' }, 403)

  try {
    const tokens = await exchangeCode(code, redirect_uri)
    if (!tokens.refresh_token) return json({ error: 'no_refresh_token' }, 400)

    const profile = await gmailGet<{ emailAddress: string }>('/profile', tokens.access_token)

    const backfillDays = Math.min(Math.max(Number(body.backfill_days) || 0, 0), 90)
    const syncFrom = new Date(Date.now() - backfillDays * 24 * 60 * 60 * 1000).toISOString()

    const { data: connection, error: connectionError } = await admin
      .from('email_connections')
      .upsert(
        {
          user_id: auth.user.id,
          provider: 'gmail',
          email: profile.emailAddress,
          target_account_id,
          last_synced_at: syncFrom,
          last_error: null,
        },
        { onConflict: 'user_id,provider' },
      )
      .select('id')
      .single()
    if (connectionError || !connection) return json({ error: 'db_error' }, 500)

    await admin.from('email_connection_secrets').upsert({
      connection_id: connection.id,
      refresh_token: tokens.refresh_token,
      updated_at: new Date().toISOString(),
    })

    return json({ email: profile.emailAddress })
  } catch (error) {
    if (error instanceof GoogleAuthError)
      return json({ error: error.code, detail: error.message }, 400)
    return json({ error: 'unexpected' }, 500)
  }
})
