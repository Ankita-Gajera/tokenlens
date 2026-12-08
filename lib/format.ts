export function formatUsd(value: number | null | undefined): string {
  if (value === null || value === undefined) return '–'
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`
  if (value >= 1e6) return `$${(value / 1e6).toFixed(2)}M`
  if (value >= 1e3) return `$${(value / 1e3).toFixed(1)}K`
  return `$${value.toFixed(value < 10 ? 2 : 0)}`
}

/** Token prices span many magnitudes; show 4 significant digits without exponent notation. */
export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined) return '–'
  if (value >= 1) return `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
  if (value === 0) return '$0'
  const digits = Math.min(12, Math.max(2, 3 - Math.floor(Math.log10(value))))
  return `$${value.toFixed(digits)}`
}

export function formatPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined) return '–'
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}%`
}

export function formatTokenAmount(raw: string, decimals: number | null): string {
  const amount = Number(raw) / 10 ** (decimals ?? 0)
  if (!Number.isFinite(amount)) return '–'
  if (amount >= 1e9) return `${(amount / 1e9).toFixed(2)}B`
  if (amount >= 1e6) return `${(amount / 1e6).toFixed(2)}M`
  if (amount >= 1e3) return `${(amount / 1e3).toFixed(2)}K`
  return amount.toLocaleString('en-US', { maximumFractionDigits: amount < 1 ? 6 : 2 })
}

export function formatAge(iso: string | null): string {
  if (!iso) return '–'
  const ms = Date.now() - Date.parse(iso)
  if (!Number.isFinite(ms)) return '–'
  const hour = 3_600_000
  const day = 24 * hour
  if (ms < hour) return `${Math.max(1, Math.round(ms / 60_000))}m`
  if (ms < 2 * day) return `${Math.round(ms / hour)}h`
  if (ms < 60 * day) return `${Math.round(ms / day)}d`
  if (ms < 730 * day) return `${Math.round(ms / (30 * day))}mo`
  return `${(ms / (365 * day)).toFixed(1)}y`
}

export function formatTimeAgo(iso: string | null): string {
  const age = formatAge(iso)
  return age === '–' ? '' : `${age} ago`
}

export function formatClock(ms: number): string {
  const d = new Date(ms)
  const day = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return `${day}, ${time}`
}
