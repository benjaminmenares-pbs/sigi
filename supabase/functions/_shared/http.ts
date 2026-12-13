import { createClient } from 'npm:@supabase/supabase-js@2'

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

export function adminClient() {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
}

export async function authenticate(req: Request) {
  const authHeader = req.headers.get('Authorization') ?? ''
  const jwt = authHeader.replace(/^Bearer\s+/i, '')
  if (!jwt) return null

  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data, error } = await client.auth.getUser(jwt)
  if (error || !data.user) return null
  return { user: data.user, client }
}

/**
 * Gmail y el dictado con IA están limitados a quien tenga acceso explícito: el primero
 * depende de una app de Google en modo prueba y el segundo se paga por uso. Esconder el
 * botón en la app no alcanza, porque la función se puede llamar igual desde afuera.
 */
export async function tieneAcceso(userId: string, feature: 'gmail' | 'dictado-ia') {
  const { data } = await adminClient()
    .from('feature_access')
    .select('feature')
    .eq('user_id', userId)
    .eq('feature', feature)
    .maybeSingle()
  return Boolean(data)
}

/**
 * Las funciones que corren por cron no tienen un usuario detrás, así que se identifican con
 * un secreto compartido. Sin esto quedan abiertas a cualquiera que sepa la URL.
 *
 * El secreto vive en la tabla `cron_auth` y no en el entorno: el cron lo lee al momento de
 * llamar y la base dice si corresponde, así que el valor no queda escrito en la definición
 * del job, no pasa por el entorno de la función y no aparece en los logs.
 */
export async function esLlamadaDeCron(req: Request) {
  const recibido = req.headers.get('x-cron-secret')
  if (!recibido) return false
  const { data } = await adminClient().rpc('validar_secreto_cron', { p_secreto: recibido })
  return data === true
}
