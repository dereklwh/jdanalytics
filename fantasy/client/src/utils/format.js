const missing = (v) => v == null || v === '' || Number.isNaN(Number(v))

// Rounds, then drops the sign of a "-0.0".
const fixed = (n, digits) => n.toFixed(digits).replace(/^-(?=0(\.0+)?$)/, '')

const FORMATS = {
  int: (n) => Math.round(n).toLocaleString('en-US'),
  dec1: (n) => fixed(n, 1),
  dec2: (n) => fixed(n, 2),
  pct1: (n) => `${fixed(n * 100, 1)}%`,
  sv3: (n) => n.toFixed(3).replace(/^0/, ''),
  signed1: (n) => (Number(fixed(n, 1)) > 0 ? `+${fixed(n, 1)}` : fixed(n, 1)),
  mph: (n) => `${fixed(n, 1)} mph`,
}

const DECIMALS = { int: 0, dec1: 1, dec2: 2, pct1: 3, sv3: 3, signed1: 1, mph: 1 }

// The smallest difference a format can show, so axis ticks don't round to a wrong label.
export const resolution = (format) => 10 ** -(DECIMALS[format] ?? 2)

// Formats a metric value using the `format` from GET /metrics. Missing values are '-'.
export function formatMetric(value, format) {
  if (missing(value)) return '-'
  return (FORMATS[format] ?? String)(Number(value))
}

// 20252026 -> 2025-26
export function seasonLabel(id) {
  const text = String(id ?? '')
  return text.length === 8 ? `${text.slice(0, 4)}-${text.slice(6)}` : text || '-'
}

export function ordinal(n) {
  if (missing(n)) return '-'
  const tail = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th')
  return `${n}${tail}`
}

const DAY = { month: 'short', day: 'numeric' }

// "Dec 22". A bare date is a calendar day; a timestamp shows in the viewer's zone.
export function shortDate(iso) {
  if (!iso) return '-'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleDateString('en-US', iso.length === 10 ? { ...DAY, timeZone: 'UTC' } : DAY)
}

// Seconds as m:ss.
export function clock(seconds) {
  if (seconds == null) return '-'
  const total = Math.round(seconds)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
