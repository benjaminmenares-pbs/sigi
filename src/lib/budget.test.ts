import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { avanceDelMes, ritmoDelMes, semaforoDe } from './budget.ts'

test('sin presupuesto no hay color', () => {
  assert.equal(semaforoDe(50000, null), null)
  assert.equal(semaforoDe(50000, 0), null)
})

test('bajo el 90% del presupuesto es verde', () => {
  assert.equal(semaforoDe(0, 100000), 'verde')
  assert.equal(semaforoDe(50000, 100000), 'verde')
  assert.equal(semaforoDe(89999, 100000), 'verde')
})

test('desde el 90% y hasta pasarse por 10% es amarillo', () => {
  assert.equal(semaforoDe(90000, 100000), 'amarillo')
  assert.equal(semaforoDe(100000, 100000), 'amarillo')
  assert.equal(semaforoDe(105000, 100000), 'amarillo')
  assert.equal(semaforoDe(110000, 100000), 'amarillo')
})

test('sobre el 110% es rojo', () => {
  assert.equal(semaforoDe(110001, 100000), 'rojo')
  assert.equal(semaforoDe(200000, 100000), 'rojo')
})

test('el avance del mes va de 0 a 1 según el día', () => {
  // Noviembre tiene 30 días.
  assert.equal(avanceDelMes('2026-11-01', new Date(2026, 10, 15)), 15 / 30)
  assert.equal(avanceDelMes('2026-11-01', new Date(2026, 10, 30)), 1)
  // Febrero bisiesto: 29 días.
  assert.equal(avanceDelMes('2024-02-01', new Date(2024, 1, 29)), 1)
})

test('un mes pasado va completo y uno futuro en cero', () => {
  assert.equal(avanceDelMes('2026-10-01', new Date(2026, 10, 15)), 1)
  assert.equal(avanceDelMes('2026-12-01', new Date(2026, 10, 15)), 0)
})

test('el ritmo compara gasto contra calendario con 10 puntos de margen', () => {
  assert.equal(ritmoDelMes(0.5, 0.5), 'al-dia')
  assert.equal(ritmoDelMes(0.59, 0.5), 'al-dia')
  assert.equal(ritmoDelMes(0.61, 0.5), 'adelantado')
  assert.equal(ritmoDelMes(0.39, 0.5), 'holgado')
  // Gastar todo el presupuesto el día 10 es ir adelantado, no "al día".
  assert.equal(ritmoDelMes(1, 1 / 3), 'adelantado')
})
