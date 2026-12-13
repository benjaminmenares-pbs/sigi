import { monthLabel, shiftMonth } from '../lib/format'

interface Props {
  month: string
  onChange: (month: string) => void
}

export default function MonthPicker({ month, onChange }: Props) {
  return (
    <div className="flex items-center justify-between gap-3">
      <button
        onClick={() => onChange(shiftMonth(month, -1))}
        className="rounded-full border border-[var(--borde-fuerte)] px-3 py-1 text-sm"
        aria-label="Mes anterior"
      >
        ‹
      </button>
      <span className="text-sm font-medium first-letter:uppercase">{monthLabel(month)}</span>
      <button
        onClick={() => onChange(shiftMonth(month, 1))}
        className="rounded-full border border-[var(--borde-fuerte)] px-3 py-1 text-sm"
        aria-label="Mes siguiente"
      >
        ›
      </button>
    </div>
  )
}
