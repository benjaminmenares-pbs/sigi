import { avanceDelMes, ritmoDelMes, semaforoDe } from '../lib/budget'
import { formatCLP } from '../lib/format'

interface Props {
  gastado: number
  presupuestado: number
  month: string
}

const colorBarra = { verde: 'var(--verde)', amarillo: 'var(--amarillo)', rojo: 'var(--rojo)' }
const colorTexto = {
  verde: 'var(--verde-texto)',
  amarillo: 'var(--amarillo-texto)',
  rojo: 'var(--rojo-texto)',
}

const RADIO = 54
const GROSOR = 12
const CIRCUNFERENCIA = 2 * Math.PI * RADIO

export default function BudgetProgress({ gastado, presupuestado, month }: Props) {
  if (presupuestado <= 0) {
    return (
      <section className="rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-4">
        <p className="text-sm text-[var(--tinta-suave)]">
          Todavía no hay presupuestos este mes. Define uno abajo y acá verás cómo vas.
        </p>
      </section>
    )
  }

  const consumo = gastado / presupuestado
  const estado = semaforoDe(gastado, presupuestado) ?? 'verde'
  const transcurrido = avanceDelMes(month)
  const ritmo = ritmoDelMes(consumo, transcurrido)
  const restante = presupuestado - gastado
  const esMesEnCurso = transcurrido > 0 && transcurrido < 1

  const textoRitmo = {
    adelantado: 'Vas gastando más rápido que el mes',
    'al-dia': 'Vas al ritmo del mes',
    holgado: 'Vas bajo el ritmo del mes',
  }[ritmo]

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-4">
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          <svg viewBox="0 0 140 140" className="h-28 w-28 -rotate-90" aria-hidden>
            <circle
              cx="70"
              cy="70"
              r={RADIO}
              fill="none"
              stroke="var(--superficie-hundida)"
              strokeWidth={GROSOR}
            />
            <circle
              cx="70"
              cy="70"
              r={RADIO}
              fill="none"
              stroke={colorBarra[estado]}
              strokeWidth={GROSOR}
              strokeLinecap="round"
              strokeDasharray={CIRCUNFERENCIA}
              strokeDashoffset={CIRCUNFERENCIA * (1 - Math.min(1, consumo))}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xl font-semibold" style={{ color: colorTexto[estado] }}>
              {Math.round(consumo * 100)}%
            </span>
            <span className="text-[10px] text-[var(--tinta-suave)]">del presupuesto</span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm text-[var(--tinta-suave)]">Gastado</p>
          <p className="text-2xl font-semibold">{formatCLP(gastado)}</p>
          <p className="mt-1 text-xs text-[var(--tinta-suave)]">
            de {formatCLP(presupuestado)} presupuestados
          </p>
          <p className="mt-2 text-sm font-medium" style={{ color: colorTexto[estado] }}>
            {restante >= 0
              ? `Quedan ${formatCLP(restante)}`
              : `Te pasaste por ${formatCLP(-restante)}`}
          </p>
        </div>
      </div>

      {esMesEnCurso && (
        <div className="flex flex-col gap-2 border-t border-[var(--borde)] pt-3">
          <p className="text-sm font-medium">{textoRitmo}</p>
          <Comparacion
            etiqueta="Presupuesto usado"
            pct={Math.min(1, consumo)}
            color={colorBarra[estado]}
          />
          <Comparacion etiqueta="Mes transcurrido" pct={transcurrido} color="var(--tinta-suave)" />
        </div>
      )}
    </section>
  )
}

function Comparacion({ etiqueta, pct, color }: { etiqueta: string; pct: number; color: string }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs text-[var(--tinta-suave)]">
        <span>{etiqueta}</span>
        <span>{Math.round(pct * 100)}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--superficie-hundida)]">
        <div
          className="h-full rounded-full"
          style={{ width: `${pct * 100}%`, background: color }}
        />
      </div>
    </div>
  )
}
