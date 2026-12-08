// Small helpers used across the app.

/**
 * Turn a typed phone number into WhatsApp format: digits only, with country code.
 * Mirrors backend/app/utils/phone.py so the frontend and backend agree.
 *   "012-345 6789"    -> "60123456789"
 *   "+60 12 345 6789" -> "60123456789"
 *   "0060123456789"   -> "60123456789"
 */
export function normalizePhone(raw: string, defaultCountryCode = '60'): string {
  let digits = (raw ?? '').replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  else if (digits.startsWith('0')) digits = defaultCountryCode + digits.slice(1)
  return digits
}

/** E.164 numbers have at most 15 digits; anything under 8 is not a real mobile number. */
export function isValidPhone(digits: string): boolean {
  return /^\d{8,15}$/.test(digits)
}

/** Show "60123456789" as "+60 12-345 6789"-ish. Only used on the user's own profile. */
export function formatPhone(digits: string): string {
  return digits ? `+${digits}` : ''
}

/** "2026-12-03" or ISO timestamp -> "3 Dec 2026" in the user's locale. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return ''
  // A plain date (YYYY-MM-DD) is parsed as local time so it does not shift a day.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

/** "2 hours ago", "3 days ago" for timestamps. */
export function timeAgo(iso: string): string {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, 'second'],
    [60, 'minute'],
    [24, 'hour'],
    [7, 'day'],
    [4.35, 'week'],
    [12, 'month'],
    [Number.POSITIVE_INFINITY, 'year'],
  ]
  let value = seconds
  for (const [size, unit] of steps) {
    if (Math.abs(value) < size) return rtf.format(-Math.round(value), unit)
    value /= size
  }
  return formatDate(iso)
}

/** Today's date as YYYY-MM-DD in local time (used as the max for date inputs). */
export function todayIso(): string {
  const d = new Date()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

/** Initials for avatar fallbacks: "Siti Aminah" -> "SA". */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}
