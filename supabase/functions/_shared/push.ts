import webpush from 'npm:web-push@3.6.7'
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export interface PushPayload {
  title: string
  body: string
  url: string
}

export interface StoredSubscription {
  id: string
  endpoint: string
  p256dh: string
  auth: string
}

let configured = false

function configure() {
  if (configured) return
  webpush.setVapidDetails(
    Deno.env.get('VAPID_SUBJECT') ?? 'mailto:no-reply@example.com',
    Deno.env.get('VAPID_PUBLIC_KEY')!,
    Deno.env.get('VAPID_PRIVATE_KEY')!,
  )
  configured = true
}

/**
 * Envía a todas las suscripciones y borra las que el navegador ya invalidó
 * (404/410), que es como se desuscribe un dispositivo que desinstaló la app.
 */
export async function sendToSubscriptions(
  admin: SupabaseClient,
  subscriptions: StoredSubscription[],
  payload: PushPayload,
): Promise<{ sent: number; removed: number; failed: number; errors: string[] }> {
  configure()
  let sent = 0
  let removed = 0
  let failed = 0
  const errors: string[] = []

  for (const subscription of subscriptions) {
    try {
      await webpush.sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        },
        JSON.stringify(payload),
      )
      sent++
    } catch (error) {
      const statusCode = (error as { statusCode?: number }).statusCode
      if (statusCode === 404 || statusCode === 410) {
        await admin.from('push_subscriptions').delete().eq('id', subscription.id)
        removed++
      } else {
        failed++
        errors.push(`${statusCode ?? 'err'}: ${(error as Error).message}`.slice(0, 200))
      }
    }
  }

  if (sent > 0) {
    await admin
      .from('push_subscriptions')
      .update({ last_notified_at: new Date().toISOString() })
      .in(
        'id',
        subscriptions.map((s) => s.id),
      )
  }

  return { sent, removed, failed, errors }
}
