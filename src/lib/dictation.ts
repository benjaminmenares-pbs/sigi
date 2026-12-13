export interface DictatedExpense {
  amount: number
  name: string
  date: string
  /** El monto venía sin unidad y es chico: puede ser $30 o $30.000. */
  ambiguousAmount: boolean
}

const MULTIPLIERS: Record<string, number> = {
  mil: 1000,
  miles: 1000,
  luca: 1000,
  lucas: 1000,
  k: 1000,
  palo: 1_000_000,
  palos: 1_000_000,
  millon: 1_000_000,
  millones: 1_000_000,
}

const UNITS: Record<string, number> = {
  cero: 0,
  un: 1,
  uno: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiuno: 21,
  veintiun: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiseis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
  treinta: 30,
  cuarenta: 40,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
  cien: 100,
  ciento: 100,
  doscientos: 200,
  trescientos: 300,
  cuatrocientos: 400,
  quinientos: 500,
  seiscientos: 600,
  setecientos: 700,
  ochocientos: 800,
  novecientos: 900,
}

// Palabras de relleno al inicio del nombre del gasto.
const LEADING_NOISE = new Set([
  'gaste',
  'gasté',
  'pague',
  'pagué',
  'compre',
  'compré',
  'puse',
  'saque',
  'saqué',
  'y',
  'e',
  'mas',
  'más',
  'como',
  'unos',
  'unas',
  'en',
  'de',
  'del',
  'para',
  'por',
  'el',
  'la',
  'los',
  'las',
  'un',
  'una',
  'al',
  'a',
  'hoy',
  'ayer',
  'anteayer',
  'tambien',
  'también',
  'otros',
  'otro',
  'otra',
])

export function stripAccents(text: string) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '')
}

/** Convierte "veintitrés mil quinientos" a 23500. Devuelve null si no es un número escrito. */
export function wordsToNumber(text: string): number | null {
  const words = stripAccents(text.toLowerCase())
    .split(/\s+/)
    .filter((w) => w && w !== 'y')
  if (words.length === 0) return null

  let total = 0
  let current = 0
  let matched = false

  for (const word of words) {
    if (word in UNITS) {
      current += UNITS[word]
      matched = true
      continue
    }
    if (word === 'mil') {
      total += (current === 0 ? 1 : current) * 1000
      current = 0
      matched = true
      continue
    }
    if (word === 'millon' || word === 'millones') {
      total += (current === 0 ? 1 : current) * 1_000_000
      current = 0
      matched = true
      continue
    }
    return null
  }

  return matched ? total + current : null
}

interface AmountMatch {
  amount: number
  ambiguous: boolean
  start: number
  end: number
}

function findAmount(segment: string): AmountMatch | null {
  const plain = stripAccents(segment.toLowerCase())

  // 1) Dígitos, con o sin separador de miles, seguidos o no de unidad: "5 mil", "12 lucas", "5.000"
  const digits = /\$?\s*(\d{1,3}(?:[.,]\d{3})+|\d+)\s*(mil|miles|lucas?|k|palos?|millon(?:es)?)?/i
  const digitMatch = digits.exec(plain)

  // 2) Número escrito en palabras seguido o no de unidad: "mil quinientos", "veinte lucas"
  // Los \b evitan que "un" calce dentro de "una" y que "cien" coma "ciento".
  const wordsPattern =
    /((?:\b(?:un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieci\w+|veinti\w+|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|ciento|cien|doscientos|trescientos|cuatrocientos|quinientos|seiscientos|setecientos|ochocientos|novecientos|mil|millones|millon)\b\s*(?:y\s*)?)+)(lucas?|palos?)?/i
  const wordMatch = wordsPattern.exec(plain)

  const fromDigits = (): AmountMatch | null => {
    if (!digitMatch) return null
    const raw = Number(digitMatch[1].replace(/[.,]/g, ''))
    if (!Number.isFinite(raw) || raw <= 0) return null
    const unit = digitMatch[2] ? MULTIPLIERS[stripAccents(digitMatch[2].toLowerCase())] : null
    const hadSeparator = /[.,]/.test(digitMatch[1])
    return {
      amount: unit ? raw * unit : raw,
      // Sin unidad ni separador y menor a mil: no se sabe si son pesos o miles.
      ambiguous: !unit && !hadSeparator && raw < 1000,
      start: digitMatch.index,
      end: digitMatch.index + digitMatch[0].length,
    }
  }

  const fromWords = (): AmountMatch | null => {
    if (!wordMatch) return null
    const value = wordsToNumber(wordMatch[1])
    if (value === null || value <= 0) return null
    const unit = wordMatch[2] ? MULTIPLIERS[stripAccents(wordMatch[2].toLowerCase())] : null
    return {
      amount: unit ? value * unit : value,
      ambiguous: !unit && value < 1000,
      start: wordMatch.index,
      end: wordMatch.index + wordMatch[0].length,
    }
  }

  const a = fromDigits()
  const b = fromWords()
  if (a && b) return a.start <= b.start ? a : b
  return a ?? b
}

function cleanName(text: string): string {
  let words = text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[,.;:]+|[,.;:]+$/g, '')
    .split(' ')
    .filter(Boolean)

  while (words.length > 0 && LEADING_NOISE.has(stripAccents(words[0].toLowerCase()))) {
    words = words.slice(1)
  }
  while (
    words.length > 0 &&
    LEADING_NOISE.has(stripAccents(words[words.length - 1].toLowerCase()))
  ) {
    words = words.slice(0, -1)
  }

  const name = words.join(' ')
  return name ? name[0].toUpperCase() + name.slice(1) : ''
}

function isoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function resolveDate(segment: string, today: Date): string {
  const plain = stripAccents(segment.toLowerCase())
  const shift = (days: number) => {
    const d = new Date(today)
    d.setDate(d.getDate() - days)
    return isoDate(d)
  }
  if (/\bantes de ayer\b|\banteayer\b/.test(plain)) return shift(2)
  if (/\bayer\b/.test(plain)) return shift(1)
  return isoDate(today)
}

/**
 * Convierte una frase dictada en gastos sueltos. Pensado para revisarse después:
 * ante la duda prefiere devolver algo editable y marcarlo, no descartarlo.
 */
export function parseDictation(text: string, today = new Date()): DictatedExpense[] {
  if (!text.trim()) return []

  // La fecha dicha al comienzo aplica a todo lo que venga después.
  const globalDate = resolveDate(text.split(/[,;\n]/)[0] ?? '', today)

  const segments = text
    .split(/\n|[,;]| y (?=[^,;]*\d)| y (?=[^,;]*(?:mil|luca))| mas | más /i)
    .map((s) => s.trim())
    .filter(Boolean)

  const results: DictatedExpense[] = []
  for (const segment of segments) {
    const match = findAmount(segment)
    if (!match) continue

    const name = cleanName(segment.slice(0, match.start) + ' ' + segment.slice(match.end))
    const date = /\bayer\b|\banteayer\b|antes de ayer/i.test(stripAccents(segment.toLowerCase()))
      ? resolveDate(segment, today)
      : globalDate

    results.push({
      amount: match.amount,
      name: name || 'Gasto',
      date,
      ambiguousAmount: match.ambiguous,
    })
  }
  return results
}
