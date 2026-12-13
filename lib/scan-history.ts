/**
 * Recent scans and what changed between two looks at the same token.
 * Pure functions, so they can be tested without a device.
 */
export type HistoryLevel = 'low' | 'medium' | 'high' | 'unknown'

/** What a token looked like at an earlier check. */
export interface ScanSnapshot {
  level: HistoryLevel
  score: number | null
  liquidityUsd?: number | null
  priceUsd?: number | null
  at: number
}

export interface RecentScan extends ScanSnapshot {
  address: string
  symbol: string | null
  name: string | null
  /** Missing on scans saved by an older version of the app. */
  imageUrl?: string | null
  /** The last check that is old enough to be worth comparing with. */
  prev?: ScanSnapshot | null
}

/** The slice of a report that the history needs. */
export interface ScanSummary {
  address: string
  symbol: string | null
  name: string | null
  imageUrl: string | null
  liquidityUsd: number | null
  priceUsd: number | null
  verdict: { level: HistoryLevel; score: number | null }
}

export const MAX_RECENT = 15
/** Re-opening or refreshing a report within this window does not count as a new check. */
export const COMPARE_AFTER_MS = 10 * 60_000

const snapshot = (item: ScanSnapshot): ScanSnapshot => ({
  level: item.level,
  score: item.score,
  liquidityUsd: item.liquidityUsd ?? null,
  priceUsd: item.priceUsd ?? null,
  at: item.at,
})

/** Put `report` at the top of the list, remembering the previous look at the same token. */
export function rememberScan(list: RecentScan[], report: ScanSummary, now: number): RecentScan[] {
  const existing = list.find((item) => item.address === report.address)
  let prev: ScanSnapshot | null = null
  if (existing) {
    prev = now - existing.at >= COMPARE_AFTER_MS ? snapshot(existing) : (existing.prev ?? null)
  }
  const entry: RecentScan = {
    address: report.address,
    symbol: report.symbol,
    name: report.name,
    imageUrl: report.imageUrl,
    level: report.verdict.level,
    score: report.verdict.score,
    liquidityUsd: report.liquidityUsd,
    priceUsd: report.priceUsd,
    at: now,
    prev,
  }
  return [entry, ...list.filter((item) => item.address !== report.address)].slice(0, MAX_RECENT)
}

export interface ScanChange {
  since: number
  /** 'worse' when the token got riskier in a way worth pointing out. */
  tone: 'worse' | 'better' | 'same'
  /** One line saying what the tone is based on. */
  headline: string
  score: { from: number; to: number; delta: number } | null
  /** Percentage change, null when either side is unknown. */
  liquidityPct: number | null
  liquidity: { from: number; to: number } | null
  pricePct: number | null
  levelChanged: { from: HistoryLevel; to: HistoryLevel } | null
}

const RANK: Record<HistoryLevel, number> = { low: 0, medium: 1, high: 2, unknown: 1 }

function pctChange(from: number | null | undefined, to: number | null | undefined): number | null {
  if (typeof from !== 'number' || typeof to !== 'number' || !(from > 0) || !Number.isFinite(to)) return null
  return ((to - from) / from) * 100
}

/** Compare the current look with the remembered one. Null when there is nothing to compare with. */
export function compareScans(current: ScanSnapshot, prev: ScanSnapshot | null | undefined): ScanChange | null {
  if (!prev) return null
  const score =
    typeof prev.score === 'number' && typeof current.score === 'number'
      ? { from: prev.score, to: current.score, delta: current.score - prev.score }
      : null
  const liquidityPct = pctChange(prev.liquidityUsd, current.liquidityUsd)
  const pricePct = pctChange(prev.priceUsd, current.priceUsd)
  const levelChanged = prev.level !== current.level ? { from: prev.level, to: current.level } : null

  const riskier = RANK[current.level] > RANK[prev.level] || (score !== null && score.delta <= -10)
  const drained = liquidityPct !== null && liquidityPct <= -20
  const safer = RANK[current.level] < RANK[prev.level] || (score !== null && score.delta >= 10)
  const deeper = liquidityPct !== null && liquidityPct >= 20
  const worse = riskier || drained
  const better = !worse && (safer || deeper)

  let headline = 'Little has changed since your last check'
  if (riskier) headline = 'Riskier than when you last checked'
  else if (drained) headline = 'Liquidity has dropped since your last check'
  else if (safer) headline = 'Looks healthier than last time'
  else if (deeper) headline = 'Liquidity has grown since your last check'

  return {
    since: prev.at,
    tone: worse ? 'worse' : better ? 'better' : 'same',
    headline,
    score,
    liquidityPct,
    liquidity: liquidityPct === null ? null : { from: prev.liquidityUsd as number, to: current.liquidityUsd as number },
    pricePct,
    levelChanged,
  }
}

/** "5 minutes", "3 hours", "2 days": how long ago the earlier check was. */
export function formatGap(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000))
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'}`
  const days = Math.round(hours / 24)
  return `${days} day${days === 1 ? '' : 's'}`
}
