export type Units = 'in' | 'mm'
export const IN = 25.4
/** Board feet in a cubic metre. */
export const BF_PER_M3 = 423.776

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

/** Inches as a fraction to the nearest 1/16. */
export function fraction(inches: number): string {
  const n = Math.round(Math.abs(inches) * 16)
  const sign = inches < 0 && n ? '-' : ''
  const whole = Math.floor(n / 16)
  const rem = n % 16
  if (!rem) return `${sign}${whole}`
  const g = gcd(rem, 16)
  return `${sign}${whole ? `${whole} ` : ''}${rem / g}/${16 / g}`
}

const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)))

/** Format a length in mm. Imperial sizes that miss a 1/16 mark also show the decimal. */
export function fmt(mm: number, units: Units): string {
  if (units === 'mm') return `${trim(mm, 1)} mm`
  const inches = mm / IN
  const off = Math.abs(inches - Math.round(inches * 16) / 16)
  const text = `${fraction(inches).replace(' ', '\u00a0')}"` // keep 1 1/2 on one line
  return off > 0.004 ? `${text} (${inches.toFixed(3)}")` : text
}

/** Text for an editable field: must survive a round trip through parseLength. */
export function fieldText(mm: number, units: Units): string {
  if (units === 'mm') return trim(mm, 1)
  const inches = mm / IN
  const off = Math.abs(inches - Math.round(inches * 16) / 16)
  return off > 0.001 ? trim(inches, 3) : fraction(inches)
}

/** Accepts "3/4", "1 1/2", "1-1/2", "0.75", and an explicit in, ", mm or cm suffix. Returns mm. */
export function parseLength(text: string, units: Units): number | null {
  const m = text.trim().toLowerCase().replace(',', '.').match(/^(.*?)\s*(mm|cm|in|"|”)?$/)
  if (!m) return null
  const body = m[1].trim()
  const suffix = m[2]
  let value: number
  const frac = body.match(/^(?:(\d+)[\s-]+)?(\d+)\s*\/\s*(\d+)$/)
  if (frac) {
    if (Number(frac[3]) === 0) return null
    value = Number(frac[1] ?? 0) + Number(frac[2]) / Number(frac[3])
  } else if (/^(\d+\.?\d*|\.\d+)$/.test(body)) value = Number(body)
  else return null
  const scale = suffix === 'mm' ? 1 : suffix === 'cm' ? 10 : suffix ? IN : units === 'mm' ? 1 : IN
  return value * scale
}
