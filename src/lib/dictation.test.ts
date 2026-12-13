import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDictation, wordsToNumber } from './dictation.ts'

const hoy = new Date('2026-10-12T12:00:00')

test('separa varios gastos de una frase corrida', () => {
  const r = parseDictation(
    'Hoy gasté 5 mil en el metro, 12 lucas en el almuerzo con Coni y 30 mil en el supermercado',
    hoy,
  )
  assert.equal(r.length, 3)
  assert.deepEqual(
    r.map((e) => [e.amount, e.name]),
    [
      [5000, 'Metro'],
      [12000, 'Almuerzo con Coni'],
      [30000, 'Supermercado'],
    ],
  )
})

test('entiende lucas, mil y palos', () => {
  assert.equal(parseDictation('20 lucas en bencina', hoy)[0].amount, 20000)
  assert.equal(parseDictation('una luca en el pan', hoy)[0].amount, 1000)
  assert.equal(parseDictation('3 palos en el auto', hoy)[0].amount, 3_000_000)
  assert.equal(parseDictation('15k en la farmacia', hoy)[0].amount, 15000)
})

test('entiende montos escritos con palabras', () => {
  assert.equal(wordsToNumber('mil quinientos'), 1500)
  assert.equal(wordsToNumber('veintitres mil'), 23000)
  assert.equal(wordsToNumber('cuarenta'), 40)
  assert.equal(parseDictation('gasté mil quinientos en el metro', hoy)[0].amount, 1500)
  assert.equal(parseDictation('veinte lucas en el super', hoy)[0].amount, 20000)
})

test('acepta montos con separador de miles y signo peso', () => {
  assert.equal(parseDictation('$12.500 en la feria', hoy)[0].amount, 12500)
  assert.equal(parseDictation('pagué 7.990 en Uber', hoy)[0].amount, 7990)
})

test('marca como ambiguo un número chico sin unidad', () => {
  const [gasto] = parseDictation('como 30 en el supermercado', hoy)
  assert.equal(gasto.amount, 30)
  assert.equal(gasto.ambiguousAmount, true)

  const [claro] = parseDictation('30 mil en el supermercado', hoy)
  assert.equal(claro.ambiguousAmount, false)
})

test('reconoce ayer y antes de ayer', () => {
  assert.equal(parseDictation('ayer gasté 5 mil en el metro', hoy)[0].date, '2026-10-11')
  assert.equal(parseDictation('antes de ayer 5 mil en el metro', hoy)[0].date, '2026-10-10')
  assert.equal(parseDictation('5 mil en el metro', hoy)[0].date, '2026-10-12')
})

test('la fecha dicha al inicio se aplica a toda la frase', () => {
  const r = parseDictation('ayer gasté 5 mil en el metro y 10 mil en el almuerzo', hoy)
  assert.equal(r.length, 2)
  assert.ok(r.every((e) => e.date === '2026-10-11'))
})

test('limpia conectores del nombre', () => {
  assert.equal(parseDictation('pagué 9 mil en la farmacia', hoy)[0].name, 'Farmacia')
  assert.equal(parseDictation('5 mil para el estacionamiento', hoy)[0].name, 'Estacionamiento')
})

test('ignora texto sin monto', () => {
  assert.deepEqual(parseDictation('hoy no gasté nada', hoy), [])
  assert.deepEqual(parseDictation('', hoy), [])
})

test('usa un nombre por defecto si solo se dice el monto', () => {
  const [gasto] = parseDictation('15 mil', hoy)
  assert.equal(gasto.amount, 15000)
  assert.equal(gasto.name, 'Gasto')
})

test('acepta una lista dictada en varias líneas', () => {
  const r = parseDictation('5 mil metro\n12 mil almuerzo\n3 mil café', hoy)
  assert.equal(r.length, 3)
  assert.deepEqual(
    r.map((e) => e.name),
    ['Metro', 'Almuerzo', 'Café'],
  )
})
