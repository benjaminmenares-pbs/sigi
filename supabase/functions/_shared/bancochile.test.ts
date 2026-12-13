import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  cleanMerchant,
  extractBodyText,
  htmlToText,
  merchantKey,
  parseBancoChileText,
  suggestCategoryName,
} from './bancochile.ts'

const sentence = (amount: string, merchant: string, date = '20/09/2026 12:37') =>
  `Nombre Apellido: Te informamos que se ha realizado una compra por ${amount} con Tarjeta de Crédito ****1234 en ${merchant} el ${date}. Revisa Saldos y Movimientos en App Mi Banco.`

test('parsea compra en CLP con separador de miles', () => {
  const result = parseBancoChileText(
    sentence('$20.307', 'MERPAGO*MERCADOLIBRE', '20/09/2026 18:37'),
  )
  assert.equal(result?.amount, 20307)
  assert.equal(result?.currency, 'CLP')
  assert.equal(result?.cardLast4, '1234')
  assert.equal(result?.merchant, 'Mercadolibre')
  assert.equal(result?.expenseDate, '2026-09-20')
  assert.equal(result?.time, '18:37')
})

test('parsea compra en USD con coma decimal', () => {
  const result = parseBancoChileText(
    sentence('US$54,28', 'REVENUE SERVICES BC', '12/09/2026 12:24'),
  )
  assert.equal(result?.amount, 54.28)
  assert.equal(result?.currency, 'USD')
  assert.equal(result?.expenseDate, '2026-09-12')
})

test('parsea montos chicos y comercios con espacios y números', () => {
  assert.equal(parseBancoChileText(sentence('$50', 'NEAT COMPANY'))?.amount, 50)
  const copec = parseBancoChileText(sentence('$26.921', 'COPEC 60075'))
  assert.equal(copec?.merchant, 'Copec 60075')
  assert.equal(copec?.amount, 26921)
})

test('limpia prefijos de procesadores de pago', () => {
  assert.equal(cleanMerchant('PAYU *UBER EATS'), 'Uber Eats')
  assert.equal(cleanMerchant('MERPAGO*DONALLIMISPA'), 'Donallimispa')
  assert.equal(cleanMerchant('FACEBK *MJQ2A764Y4'), 'Facebook Ads')
  assert.equal(cleanMerchant('Red Movilidad Santiago'), 'Red Movilidad Santiago')
})

test('devuelve null cuando el correo no es una compra', () => {
  assert.equal(parseBancoChileText('Te informamos una transferencia por $10.000 a Juan'), null)
})

test('normaliza el comercio para reglas aprendidas', () => {
  assert.equal(merchantKey('Copec 60075'), 'copec')
  assert.equal(merchantKey('Café Ñandú'), 'cafe nandu')
})

test('sugiere categorías por palabras clave', () => {
  assert.equal(suggestCategoryName('Uber Eats'), 'Comida')
  assert.equal(suggestCategoryName('Uber Trip'), 'Transporte')
  assert.equal(suggestCategoryName('Copec 60075'), 'Transporte')
  assert.equal(suggestCategoryName('Farmabien 4'), 'Salud')
  assert.equal(suggestCategoryName('Canva'), 'Servicios')
  assert.equal(suggestCategoryName('Mercadolibre'), 'Compras')
  assert.equal(suggestCategoryName('Express Irarrazaval'), 'Comida')
  assert.equal(suggestCategoryName('Neat Company'), null)
})

test('convierte HTML con entidades a texto', () => {
  const html = '<td>Tarjeta de Cr&eacute;dito &nbsp;<b>****1234</b></td><style>p{}</style>'
  assert.equal(htmlToText(html), 'Tarjeta de Crédito ****1234')
})

test('extrae el texto de un mensaje multipart de Gmail', () => {
  const html = `<p>${sentence('$1.500', 'MERPAGO*PEREIRA', '19/09/2026 18:48')}</p>`
  const data = Buffer.from(html, 'utf-8').toString('base64url')
  const payload = {
    mimeType: 'multipart/alternative',
    parts: [{ mimeType: 'text/html', body: { data } }],
  }
  const parsed = parseBancoChileText(extractBodyText(payload))
  assert.equal(parsed?.amount, 1500)
  assert.equal(parsed?.merchant, 'Pereira')
})
