import { adminClient, corsHeaders, esLlamadaDeCron, json } from '../_shared/http.ts'

const TIMEZONE = 'America/Santiago'

/** Hoy en Chile, como YYYY-MM-DD. */
function todayIn(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function addMonth(month: string): string {
  const d = new Date(`${month}T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + 1)
  return d.toISOString().slice(0, 10)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  // La llama el cron, no una persona: sin el secreto quedaba abierta a cualquiera.
  if (!(await esLlamadaDeCron(req))) return json({ error: 'unauthorized' }, 401)

  const admin = adminClient()
  const today = todayIn(TIMEZONE)
  const thisMonth = `${today.slice(0, 7)}-01`

  // Vencidas: las que esperan un mes que ya empezó.
  const { data: rules } = await admin
    .from('recurring_expenses')
    .select('*')
    .eq('is_active', true)
    .lte('next_month', thisMonth)

  const created: string[] = []
  const finished: string[] = []
  const skippedClosed: string[] = []

  // Un mes cerrado no admite gastos: la regla igual avanza su contador para no quedarse
  // atascada intentando el mismo mes todos los días.
  const { data: cierres } = await admin.from('month_closures').select('household_id, month')
  const mesesCerrados = new Set(
    (cierres ?? []).map((c) => `${c.household_id}|${String(c.month).slice(0, 7)}`),
  )

  for (const rule of rules ?? []) {
    // Se ponen al día mes por mes: si estuvo caída una semana, no se salta ninguno.
    let month: string = rule.next_month
    let done: number = rule.installments_done
    let active = true

    while (month <= thisMonth && active) {
      const day = String(rule.day_of_month).padStart(2, '0')
      const fecha = `${month.slice(0, 7)}-${day}`

      if (mesesCerrados.has(`${rule.household_id}|${month.slice(0, 7)}`)) {
        skippedClosed.push(`${rule.name} ${fecha}`)
        done += 1
        month = addMonth(month)
        if (rule.installments_total && done >= rule.installments_total) {
          active = false
          finished.push(rule.name)
        }
        continue
      }

      const { error } = await admin.from('expenses').insert({
        household_id: rule.household_id,
        created_by: rule.created_by,
        paid_by: rule.paid_by,
        is_shared: rule.is_shared,
        split: rule.split,
        category_id: rule.category_id,
        amount: rule.amount,
        currency: rule.currency,
        merchant: rule.installments_total
          ? `${rule.name} (${done + 1}/${rule.installments_total})`
          : rule.name,
        description: 'Gasto recurrente',
        expense_date: fecha,
        source: 'manual',
        // Ya viene con todo definido: no hay nada que clasificar.
        status: rule.category_id ? 'categorized' : 'pending',
        recurring_id: rule.id,
      })

      // El índice único evita duplicados si la función corre dos veces el mismo día.
      if (error && !error.message.includes('duplicate')) break
      if (!error) created.push(`${rule.name} ${fecha}`)

      done += 1
      month = addMonth(month)
      if (rule.installments_total && done >= rule.installments_total) {
        active = false
        finished.push(rule.name)
      }
    }

    await admin
      .from('recurring_expenses')
      .update({ installments_done: done, next_month: month, is_active: active })
      .eq('id', rule.id)
  }

  return json({
    status: 'ok',
    today,
    revisadas: (rules ?? []).length,
    created,
    finished,
    skippedClosed,
  })
})
