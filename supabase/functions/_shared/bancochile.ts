export interface ParsedPurchase {
  amount: number
  currency: 'CLP' | 'USD'
  cardLast4: string
  rawMerchant: string
  merchant: string
  expenseDate: string
  time: string
}

interface GmailPart {
  mimeType?: string
  body?: { data?: string }
  parts?: GmailPart[]
}

const PURCHASE_RE =
  /compra por\s+(US\$|\$)\s*([\d.,]+)\s+con\s+Tarjeta\s+de\s+(?:Cr[eé]dito|D[eé]bito)\s+\*{2,4}(\d{4})\s+en\s+(.+?)\s+el\s+(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/i

const PROCESSOR_PREFIX =
  /^(?:MERPAGO|MERCADOPAGO|MERCADO PAGO|PAYU|SUMUP|FLOW|KHIPU|TRANSBANK|GETNET)\s*\*\s*/i

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  ntilde: 'ñ',
  Ntilde: 'Ñ',
  uuml: 'ü',
}

export function decodeBase64Url(data: string): string {
  const base64 = data.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  return new TextDecoder('utf-8').decode(bytes)
}

export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&([a-zA-Z]+);/g, (whole, name: string) => NAMED_ENTITIES[name] ?? whole)
    .replace(/\s+/g, ' ')
    .trim()
}

export function extractBodyText(payload: GmailPart): string {
  const chunks: string[] = []
  const walk = (part: GmailPart) => {
    if (part.body?.data && part.mimeType?.startsWith('text/')) {
      const decoded = decodeBase64Url(part.body.data)
      chunks.push(part.mimeType === 'text/html' ? htmlToText(decoded) : decoded)
    }
    part.parts?.forEach(walk)
  }
  walk(payload)
  return chunks.join(' ').replace(/\s+/g, ' ').trim()
}

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .replace(/(^|[\s*/-])([a-záéíóúñ])/g, (_, sep: string, ch: string) => sep + ch.toUpperCase())
}

export function cleanMerchant(raw: string): string {
  const collapsed = raw.replace(/\s+/g, ' ').trim()
  if (/^FACEBK\b/i.test(collapsed)) return 'Facebook Ads'
  const withoutProcessor = collapsed.replace(PROCESSOR_PREFIX, '').trim()
  return titleCase(withoutProcessor || collapsed)
}

export function merchantKey(merchant: string): string {
  return merchant
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseAmount(raw: string, currency: 'CLP' | 'USD'): number {
  const withoutThousands = raw.replace(/\./g, '')
  const normalized =
    currency === 'USD' || withoutThousands.includes(',')
      ? withoutThousands.replace(',', '.')
      : withoutThousands
  return Number(normalized)
}

export function parseBancoChileText(text: string): ParsedPurchase | null {
  const match = PURCHASE_RE.exec(text)
  if (!match) return null

  const [, symbol, rawAmount, cardLast4, rawMerchant, dd, mm, yyyy, hh, min] = match
  const currency = symbol.toUpperCase() === 'US$' ? 'USD' : 'CLP'
  const amount = parseAmount(rawAmount, currency)
  if (!Number.isFinite(amount) || amount <= 0) return null

  const day = Number(dd)
  const month = Number(mm)
  if (month < 1 || month > 12 || day < 1 || day > 31) return null

  return {
    amount,
    currency,
    cardLast4,
    rawMerchant: rawMerchant.trim(),
    merchant: cleanMerchant(rawMerchant),
    expenseDate: `${yyyy}-${mm}-${dd}`,
    time: `${hh}:${min}`,
  }
}

const KEYWORD_RULES: { category: string; keywords: string[] }[] = [
  {
    category: 'Comida',
    keywords: [
      'uber eats',
      'rappi',
      'pedidosya',
      'pedidos ya',
      'mcdonald',
      'burger',
      'starbucks',
      'juan valdez',
      'cafe',
      'restaurant',
      'pizza',
      'sushi',
      'panaderia',
      'pansemilla',
      'pasteleria',
      'fudo',
      'doggis',
      'jumbo',
      'lider',
      'unimarc',
      'santa isabel',
      'tottus',
      'express',
      'supermercado',
      'minimarket',
      'frutas',
      'verduras',
      'carniceria',
      'almacen',
    ],
  },
  {
    category: 'Transporte',
    keywords: [
      'uber',
      'cabify',
      'didi',
      'copec',
      'shell',
      'petrobras',
      'enex',
      'autopista',
      'peaje',
      'tag',
      'red movilidad',
      'metro',
      'bip',
      'estacionamiento',
      'parking',
      'turbus',
      'tur bus',
      'pullman',
      'latam',
      'sky airline',
      'jetsmart',
    ],
  },
  {
    category: 'Salud',
    keywords: [
      'farma',
      'cruz verde',
      'salcobrand',
      'ahumada',
      'clinica',
      'medico',
      'dental',
      'dentista',
      'laboratorio',
      'kinesi',
      'optica',
    ],
  },
  {
    category: 'Entretenimiento',
    keywords: [
      'netflix',
      'spotify',
      'disney',
      'hbo',
      'steam',
      'cine',
      'youtube',
      'playstation',
      'xbox',
      'nintendo',
      'ticketmaster',
      'puntoticket',
      'teatro',
      'twitch',
    ],
  },
  {
    category: 'Servicios',
    keywords: [
      'canva',
      'adobe',
      'google',
      'apple',
      'openai',
      'chatgpt',
      'anthropic',
      'claude',
      'notion',
      'zoom',
      'dropbox',
      'microsoft',
      'github',
      'entel',
      'movistar',
      'claro',
      'wom',
      'vtr',
      'enel',
      'aguas',
      'cge',
      'metrogas',
      'gasco',
      'lipigas',
      'chilquinta',
      'saesa',
      'internet',
    ],
  },
  {
    category: 'Compras',
    keywords: [
      'mercadolibre',
      'mercado libre',
      'amazon',
      'aliexpress',
      'temu',
      'shein',
      'falabella',
      'paris',
      'ripley',
      'zara',
      'h m',
      'lapolar',
      'la polar',
      'hites',
      'abcdin',
      'nike',
      'adidas',
      'decathlon',
    ],
  },
  {
    category: 'Vivienda',
    keywords: ['sodimac', 'easy', 'homecenter', 'ikea', 'ferreteria', 'arriendo', 'gasto comun'],
  },
  {
    category: 'Educación',
    keywords: [
      'udemy',
      'coursera',
      'universidad',
      'colegio',
      'duoc',
      'platzi',
      'domestika',
      'libreria',
    ],
  },
  {
    category: 'Mascotas',
    keywords: ['veterin', 'petco', 'mascota', 'petshop', 'pet shop'],
  },
]

export function suggestCategoryName(merchant: string): string | null {
  const key = ` ${merchantKey(merchant)}`
  for (const rule of KEYWORD_RULES) {
    if (rule.keywords.some((keyword) => key.includes(` ${keyword}`))) return rule.category
  }
  return null
}
