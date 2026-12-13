import { useNavigate } from 'react-router-dom'
import { formatCLPShort, monthKey, shortMonthLabel } from '../lib/format'

interface Props {
  data: { month: string; total: number }[]
}

export default function ExpenseEvolutionChart({ data }: Props) {
  const navigate = useNavigate()
  const max = Math.max(...data.map((d) => d.total), 1)
  const currentMonth = monthKey(new Date())

  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold text-[var(--tinta-suave)]">Evolución de gastos</h2>
      <div
        className="flex items-end gap-2 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-4"
        role="img"
        aria-label={`Gastos mensuales: ${data.map((d) => `${shortMonthLabel(d.month)} ${formatCLPShort(d.total)}`).join(', ')}`}
      >
        {data.map((d) => {
          const heightPct = Math.max(4, Math.round((d.total / max) * 100))
          const isCurrent = d.month === currentMonth
          return (
            <button
              key={d.month}
              onClick={() => navigate('/gastos', { state: { month: d.month } })}
              className="flex flex-1 flex-col items-center gap-1"
              aria-label={`Ver gastos de ${shortMonthLabel(d.month)}`}
            >
              <span className="text-[10px] text-[var(--tinta-suave)]">
                {d.total > 0 ? formatCLPShort(d.total) : ''}
              </span>
              <div className="flex h-24 w-full items-end">
                <div
                  className={`w-full rounded-t-md ${
                    isCurrent ? 'bg-[var(--tinta)]' : 'bg-[var(--borde-fuerte)]'
                  }`}
                  style={{ height: `${heightPct}%` }}
                />
              </div>
              <span className="text-[10px] first-letter:uppercase text-[var(--tinta-suave)]">
                {shortMonthLabel(d.month)}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
