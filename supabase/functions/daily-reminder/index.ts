import { adminClient, corsHeaders, esLlamadaDeCron, json } from '../_shared/http.ts'
import { syncConnection } from '../_shared/sync.ts'
import { sendToSubscriptions } from '../_shared/push.ts'

const TIMEZONE = 'America/Santiago'
const DEFAULT_REMINDER_HOUR = 21

function localHour(timeZone: string): number {
  return Number(
    new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hour12: false }).format(
      new Date(),
    ),
  )
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  // Esta función no tiene un usuario detrás: la llama el cron. El secreto compartido es
  // lo único que la identifica, y sin él quedaba abierta a cualquiera con la URL.
  if (!(await esLlamadaDeCron(req))) return json({ error: 'unauthorized' }, 401)

  // El cron corre cada hora: cada persona recibe el aviso a la hora que eligió, en horario
  // de Chile, así el cambio de horario de verano no lo descuadra. `force` permite probarlo
  // a cualquier hora.
  const body = await req.json().catch(() => ({}))
  const force = body?.force === true
  const hour = localHour(TIMEZONE)

  const admin = adminClient()

  const { data: preferences } = await admin
    .from('user_preferences')
    .select('user_id, reminder_hour')
  const hourByUser = new Map((preferences ?? []).map((p) => [p.user_id, p.reminder_hour]))
  const isDue = (userId: string) =>
    force || (hourByUser.get(userId) ?? DEFAULT_REMINDER_HOUR) === hour

  const { data: subscriptions } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth, user_id')
  const dueUsers = new Set(
    (subscriptions ?? []).filter((s) => isDue(s.user_id)).map((s) => s.user_id),
  )

  // Solo se revisa el correo de quienes están por recibir el aviso.
  const { data: connections } = await admin.from('email_connections').select('*')
  const synced: Record<string, unknown>[] = []
  for (const connection of connections ?? []) {
    if (!dueUsers.has(connection.user_id)) continue
    const result = await syncConnection(admin, connection)
    synced.push({ user: connection.user_id, ...result })
  }

  if (!subscriptions || dueUsers.size === 0) {
    return json({ status: 'ok', hour, synced, notified: 0, reason: 'nobody_due' })
  }

  const byUser = new Map<string, typeof subscriptions>()
  for (const subscription of subscriptions) {
    const list = byUser.get(subscription.user_id) ?? []
    list.push(subscription)
    byUser.set(subscription.user_id, list)
  }

  let notified = 0
  const results: unknown[] = []
  for (const [userId, userSubscriptions] of byUser) {
    if (!dueUsers.has(userId)) continue

    const { data: memberships } = await admin
      .from('household_members')
      .select('household_id')
      .eq('user_id', userId)
    const accountIds = (memberships ?? []).map((m) => m.household_id)
    if (accountIds.length === 0) continue

    // Solo los que importó o creó esta persona: los del otro no son su tarea.
    const { count } = await admin
      .from('expenses')
      .select('id', { count: 'exact', head: true })
      .in('household_id', accountIds)
      .eq('status', 'pending')
      .eq('created_by', userId)

    // Sin pendientes no se molesta a nadie.
    if (!count && !force) continue

    results.push(
      await sendToSubscriptions(admin, userSubscriptions, {
        title: `${count} gasto${count > 1 ? 's' : ''} por clasificar`,
        body:
          count && count > 1
            ? 'Revisa tus compras y elige cuenta y categoría.'
            : 'Revisa tu compra y elige cuenta y categoría.',
        url: '/pendientes',
      }),
    )
    notified++
  }

  return json({ status: 'ok', hour, synced, notified, results })
})
