import { adminClient, authenticate, corsHeaders, json } from '../_shared/http.ts'
import { sendToSubscriptions } from '../_shared/push.ts'

interface Body {
  action: 'subscribe' | 'unsubscribe' | 'test'
  endpoint?: string
  p256dh?: string
  auth?: string
  user_agent?: string
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const authed = await authenticate(req)
  if (!authed) return json({ error: 'unauthorized' }, 401)

  const body: Body = await req.json().catch(() => ({ action: 'test' }) as Body)
  const admin = adminClient()

  if (body.action === 'subscribe') {
    if (!body.endpoint || !body.p256dh || !body.auth) return json({ error: 'missing_params' }, 400)
    const { error } = await admin.from('push_subscriptions').upsert(
      {
        user_id: authed.user.id,
        endpoint: body.endpoint,
        p256dh: body.p256dh,
        auth: body.auth,
        user_agent: body.user_agent ?? null,
      },
      { onConflict: 'endpoint' },
    )
    if (error) return json({ error: error.message }, 500)
    return json({ ok: true })
  }

  if (body.action === 'unsubscribe') {
    if (!body.endpoint) return json({ error: 'missing_params' }, 400)
    await admin
      .from('push_subscriptions')
      .delete()
      .eq('user_id', authed.user.id)
      .eq('endpoint', body.endpoint)
    return json({ ok: true })
  }

  const { data: subscriptions } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', authed.user.id)
  if (!subscriptions || subscriptions.length === 0) return json({ error: 'no_subscriptions' }, 400)

  const result = await sendToSubscriptions(admin, subscriptions, {
    title: 'Sigi',
    body: 'Notificación de prueba. Si la ves, los recordatorios van a funcionar.',
    url: '/pendientes',
  })
  return json(result)
})
