import Anthropic from 'npm:@anthropic-ai/sdk@0.133.0'
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@0.133.0/helpers/zod'
import { z } from 'npm:zod@4.6.7'
import { adminClient, authenticate, corsHeaders, json, tieneAcceso } from '../_shared/http.ts'

const TIMEZONE = 'America/Santiago'

const ExpenseSchema = z.object({
  amount: z.number().describe('Monto en pesos chilenos, entero, sin puntos ni símbolos'),
  name: z.string().describe('Nombre corto del gasto, en minúsculas salvo nombres propios'),
  date: z.string().describe('Fecha del gasto en formato YYYY-MM-DD'),
  category: z.string().nullable().describe('Categoría exacta de la lista, o null si ninguna calza'),
  account: z.string().nullable().describe('Nombre exacto de la cuenta de la lista, o null'),
  split: z
    .enum(['equal', 'payer', 'other'])
    .describe(
      'Cómo se cobra: equal mitad y mitad, payer entero de quien habla, other entero de la pareja',
    ),
  uncertain: z
    .boolean()
    .describe('true si el monto o algún dato quedó dudoso y conviene revisarlo'),
})

const ResultSchema = z.object({
  expenses: z.array(ExpenseSchema),
})

function todayIn(timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
  return parts
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const auth = await authenticate(req)
  if (!auth) return json({ error: 'unauthorized' }, 401)

  // El modelo se paga por uso: solo lo llama quien tenga el acceso dado a mano. Los demas
  // reciben 'sin_acceso' y la app cae al parser de reglas, que es gratis.
  if (!(await tieneAcceso(auth.user.id, 'dictado-ia'))) return json({ error: 'sin_acceso' }, 403)

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
  if (!apiKey) return json({ error: 'missing_api_key' }, 503)

  const body = await req.json().catch(() => ({}))
  const text: string = typeof body?.text === 'string' ? body.text.trim() : ''
  if (!text) return json({ error: 'empty_text' }, 400)
  if (text.length > 2000) return json({ error: 'text_too_long' }, 400)

  const admin = adminClient()

  const { data: memberships } = await admin
    .from('household_members')
    .select('household_id')
    .eq('user_id', auth.user.id)
  const accountIds = (memberships ?? []).map((m) => m.household_id)
  if (accountIds.length === 0) return json({ error: 'no_accounts' }, 400)

  const [{ data: accounts }, { data: categories }] = await Promise.all([
    admin.from('households').select('id, name, type').in('id', accountIds),
    admin.from('categories').select('id, name, household_id').in('household_id', accountIds),
  ])

  const today = todayIn(TIMEZONE)
  const accountList = (accounts ?? [])
    .map((a) => `- "${a.name}" (${a.type === 'shared' ? 'compartida con la pareja' : 'personal'})`)
    .join('\n')
  const categoryNames = [...new Set((categories ?? []).map((c) => c.name))]

  const client = new Anthropic({ apiKey })

  try {
    const response = await client.messages.parse({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      output_config: { effort: 'low', format: zodOutputFormat(ResultSchema) },
      system: [
        'Extraes gastos de una frase dictada por una persona en Chile y los devuelves estructurados.',
        '',
        'Reglas de montos (pesos chilenos):',
        '- "luca" y "lucas" significan miles: "12 lucas" son 12000.',
        '- "palo" y "palos" significan millones: "2 palos" son 2000000.',
        '- "k" significa miles: "15k" son 15000.',
        '- Montos escritos con palabras: "mil quinientos" son 1500.',
        '- Un número suelto y chico casi siempre significa miles en lenguaje hablado chileno:',
        '  "como 30 en el super" son 30000. Pero si el comercio es claramente barato',
        '  (metro, micro, pan, estacionamiento) puede ser el valor literal. En cualquier caso',
        '  en que dudes del monto, marca uncertain en true.',
        '',
        'Reglas de fechas:',
        `- Hoy es ${today}. Si no se menciona fecha, usa hoy.`,
        '- "ayer", "anteayer", "el lunes" y similares se resuelven a una fecha concreta.',
        '- Una fecha dicha al comienzo aplica a todos los gastos que vengan después.',
        '',
        'Reglas del nombre:',
        '- Corto y legible, sin los conectores del dictado. "en el almuerzo con Coni" queda',
        '  como "Almuerzo con Coni". Nunca inventes un comercio que no se dijo.',
        '',
        'Cuentas disponibles:',
        accountList,
        '- Elige la compartida para gastos que suenen de los dos (super, arriendo, salidas juntos)',
        '  y la personal para gastos claramente individuales. Si no está claro, devuelve null.',
        '',
        'Categorías disponibles (usa el nombre exacto o null):',
        categoryNames.map((n) => `- ${n}`).join('\n'),
        '',
        'Reglas de reparto (campo split), solo relevante en la cuenta compartida:',
        '- "equal" por defecto: el gasto se divide mitad y mitad.',
        '- "other" cuando el gasto es para la pareja y hay que cobrárselo entero:',
        '  "le compré un regalo a Coni", "pagué su almuerzo", "le presté para el taxi".',
        '- "payer" cuando quien habla aclara que lo asume entero: "esto lo pago yo", "va por mi cuenta".',
        '',
        'Si la frase no contiene ningún gasto, devuelve una lista vacía.',
      ].join('\n'),
      messages: [{ role: 'user', content: text }],
    })

    if (response.stop_reason === 'refusal') {
      return json({ error: 'refusal' }, 400)
    }

    const parsed = response.parsed_output
    if (!parsed) return json({ error: 'unparsed' }, 502)

    // Se devuelven ids resueltos para que el cliente no tenga que adivinar nombres.
    const accountByName = new Map((accounts ?? []).map((a) => [a.name, a.id]))
    const expenses = parsed.expenses
      .filter((e) => Number.isFinite(e.amount) && e.amount > 0)
      .map((e) => {
        const accountId = e.account ? (accountByName.get(e.account) ?? null) : null
        const categoryId = e.category
          ? ((categories ?? []).find(
              (c) => c.name === e.category && (!accountId || c.household_id === accountId),
            )?.id ?? null)
          : null
        return {
          amount: Math.round(e.amount),
          name: e.name || 'Gasto',
          date: e.date,
          accountId,
          categoryId,
          split: e.split ?? 'equal',
          uncertain: e.uncertain === true,
        }
      })

    return json({ expenses, usage: response.usage })
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return json({ error: 'bad_api_key' }, 502)
    if (error instanceof Anthropic.RateLimitError) return json({ error: 'rate_limited' }, 429)
    if (error instanceof Anthropic.APIError)
      return json({ error: 'api_error', status: error.status }, 502)
    return json({ error: 'unexpected' }, 500)
  }
})
