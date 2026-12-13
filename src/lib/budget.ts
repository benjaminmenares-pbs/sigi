export type Semaforo = 'verde' | 'amarillo' | 'rojo'

/**
 * Color de una categoría según cuánto lleva gastado de su presupuesto del mes:
 * verde bajo el 90%, amarillo desde ahí hasta pasarse por un 10%, rojo sobre 110%.
 * Sin presupuesto no hay color.
 */
export function semaforoDe(gastado: number, presupuesto: number | null): Semaforo | null {
  if (presupuesto === null || presupuesto <= 0) return null
  const ratio = gastado / presupuesto
  if (ratio > 1.1) return 'rojo'
  if (ratio >= 0.9) return 'amarillo'
  return 'verde'
}

/**
 * Qué porción del mes va corrida, de 0 a 1. Un mes pasado va completo y uno futuro en cero,
 * para poder comparar el avance del presupuesto contra el avance del calendario.
 */
export function avanceDelMes(month: string, hoy = new Date()): number {
  const inicio = new Date(`${month}T00:00:00`)
  const mesDeHoy = new Date(hoy.getFullYear(), hoy.getMonth(), 1)

  if (inicio < mesDeHoy) return 1
  if (inicio > mesDeHoy) return 0

  const diasDelMes = new Date(inicio.getFullYear(), inicio.getMonth() + 1, 0).getDate()
  return hoy.getDate() / diasDelMes
}

export type Ritmo = 'holgado' | 'al-dia' | 'adelantado'

/**
 * Compara cuánto del presupuesto se lleva gastado contra cuánto del mes va corrido. Gastar
 * el 60% a mitad de mes no es lo mismo que gastarlo el día 28. El margen de 10 puntos evita
 * que el veredicto salte de un día para otro.
 */
export function ritmoDelMes(pctGastado: number, pctTranscurrido: number): Ritmo {
  if (pctGastado > pctTranscurrido + 0.1) return 'adelantado'
  if (pctGastado < pctTranscurrido - 0.1) return 'holgado'
  return 'al-dia'
}
