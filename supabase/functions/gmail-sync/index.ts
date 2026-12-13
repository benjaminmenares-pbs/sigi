import { adminClient, authenticate, corsHeaders, json, tieneAcceso } from '../_shared/http.ts'
import { syncConnection } from '../_shared/sync.ts'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_RANGE_DAYS = 370

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const auth = await authenticate(req)
  if (!auth) return json({ error: 'unauthorized' }, 401)

  // La app de Google esta en modo prueba: solo funciona para los usuarios autorizados ahi.
  if (!(await tieneAcceso(auth.user.id, 'gmail'))) return json({ error: 'sin_acceso' }, 403)

  const body = await req.json().catch(() => ({}))
  const from: string | undefined = body?.from
  const to: string | undefined = body?.to

  if (from || to) {
    if (!from || !to || !DATE_RE.test(from) || !DATE_RE.test(to)) {
      return json({ error: 'invalid_range' }, 400)
    }
    const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000
    if (days < 0) return json({ error: 'invalid_range' }, 400)
    if (days > MAX_RANGE_DAYS) return json({ error: 'range_too_long' }, 400)
  }

  const admin = adminClient()
  const { data: connection } = await admin
    .from('email_connections')
    .select('*')
    .eq('user_id', auth.user.id)
    .eq('provider', 'gmail')
    .maybeSingle()
  if (!connection) return json({ status: 'not_connected' })

  const result = await syncConnection(admin, connection, from && to ? { from, to } : {})
  return json(result, result.status === 'error' ? 500 : 200)
})
