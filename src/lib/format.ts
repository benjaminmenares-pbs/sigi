export function formatCLP(amount: number) {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(amount)
}

export function formatMoney(amount: number, currency: string) {
  if (currency === 'CLP') return formatCLP(amount)
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amount)
}

export function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`
}

export function shiftMonth(month: string, delta: number) {
  const date = new Date(`${month}T00:00:00`)
  date.setMonth(date.getMonth() + delta)
  return monthKey(date)
}

export function monthLabel(monthStr: string) {
  const date = new Date(`${monthStr}T00:00:00`)
  return new Intl.DateTimeFormat('es-CL', { month: 'long', year: 'numeric' }).format(date)
}

export function shortMonthLabel(monthStr: string) {
  const date = new Date(`${monthStr}T00:00:00`)
  return new Intl.DateTimeFormat('es-CL', { month: 'short' }).format(date).replace('.', '')
}

export function monthsBack(n: number, from = new Date()) {
  const months: string[] = []
  for (let i = n - 1; i >= 0; i--) {
    months.push(monthKey(new Date(from.getFullYear(), from.getMonth() - i, 1)))
  }
  return months
}

export function formatCLPShort(amount: number) {
  if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`
  if (amount >= 1_000) return `$${Math.round(amount / 1000)}k`
  return formatCLP(amount)
}
