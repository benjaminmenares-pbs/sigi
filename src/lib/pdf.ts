import { formatCLP, monthLabel } from './format'
import type { AccountMember, Category, Expense, ExpenseSplit } from '../types'

export interface ResumenMes {
  cuenta: string
  month: string
  expenses: Expense[]
  categories: Category[]
  members: AccountMember[]
  /** Quién le debe a quién al cerrar, si la cuenta es compartida. */
  saldo?: { deudor: string; acreedor: string; monto: number } | null
}

const etiquetaSplit: Record<ExpenseSplit, string> = {
  equal: 'Mitad y mitad',
  payer: 'De quien pagó',
  other: 'De la otra persona',
}

/**
 * Arma el PDF del mes con el detalle de los gastos.
 *
 * jsPDF se importa de forma dinámica: pesa bastante y solo hace falta cuando alguien pide el
 * documento, así que no viaja en la carga inicial de la app.
 */
export async function generarPdfDelMes(datos: ResumenMes): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])

  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const nombreCategoria = new Map(datos.categories.map((c) => [c.id, c.name]))
  const nombrePersona = new Map(datos.members.map((m) => [m.user_id, m.display_name]))

  const mes = monthLabel(datos.month)
  const total = datos.expenses.reduce((suma, e) => suma + Number(e.amount), 0)

  doc.setFontSize(18)
  doc.text('Sigi', 40, 50)
  doc.setFontSize(13)
  doc.text(`${datos.cuenta} · ${mes.charAt(0).toUpperCase() + mes.slice(1)}`, 40, 70)

  doc.setFontSize(10)
  doc.setTextColor(110)
  doc.text(
    `Generado el ${new Date().toLocaleDateString('es-CL')} · ${datos.expenses.length} gastos`,
    40,
    88,
  )
  doc.setTextColor(0)

  // Resumen: total, cuánto puso cada uno y el saldo que quedó.
  const resumen: string[][] = [['Total del mes', formatCLP(total)]]
  for (const m of datos.members) {
    const puesto = datos.expenses
      .filter((e) => !e.is_shared && e.paid_by === m.user_id)
      .reduce((suma, e) => suma + Number(e.amount), 0)
    resumen.push([`Puso ${m.display_name}`, formatCLP(puesto)])
  }
  const enConjunto = datos.expenses
    .filter((e) => e.is_shared)
    .reduce((suma, e) => suma + Number(e.amount), 0)
  if (enConjunto > 0) resumen.push(['En conjunto', formatCLP(enConjunto)])
  if (datos.saldo) {
    resumen.push([
      'Saldo',
      `${datos.saldo.deudor} le debe a ${datos.saldo.acreedor} ${formatCLP(datos.saldo.monto)}`,
    ])
  } else {
    resumen.push(['Saldo', 'Mes saldado'])
  }

  autoTable(doc, {
    startY: 104,
    body: resumen,
    theme: 'plain',
    styles: { fontSize: 10, cellPadding: 4 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 140 } },
  })

  const filas = [...datos.expenses]
    .sort((a, b) => a.expense_date.localeCompare(b.expense_date))
    .map((e) => [
      e.expense_date,
      e.merchant ?? 'Gasto',
      e.category_id ? (nombreCategoria.get(e.category_id) ?? 'Sin categoría') : 'Sin categoría',
      e.is_shared ? 'En conjunto' : (nombrePersona.get(e.paid_by ?? '') ?? '—'),
      e.is_shared ? '—' : etiquetaSplit[e.split ?? 'equal'],
      formatCLP(Number(e.amount)),
    ])

  autoTable(doc, {
    startY: (doc as { lastAutoTable?: { finalY: number } }).lastAutoTable!.finalY + 16,
    head: [['Fecha', 'Gasto', 'Categoría', 'Pagó', 'Cómo se cobra', 'Monto']],
    body: filas,
    styles: { fontSize: 9, cellPadding: 4 },
    headStyles: { fillColor: [217, 72, 15], textColor: [255, 255, 255] },
    columnStyles: { 5: { halign: 'right' } },
    foot: [['', '', '', '', 'Total', formatCLP(total)]],
    footStyles: { fillColor: [239, 235, 231], textColor: [26, 18, 12], halign: 'right' },
  })

  return doc.output('blob')
}

/**
 * Entrega el PDF al teléfono. En iOS la hoja de compartir es la única forma cómoda de
 * guardarlo desde una app instalada; en el resto se baja como archivo.
 */
export async function entregarPdf(blob: Blob, nombre: string) {
  const archivo = new File([blob], nombre, { type: 'application/pdf' })

  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: nombre })
      return
    } catch {
      // Si se cancela la hoja de compartir, se cae al método de descarga.
    }
  }

  const url = URL.createObjectURL(blob)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  enlace.click()
  URL.revokeObjectURL(url)
}
