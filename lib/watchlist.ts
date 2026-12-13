/**
 * Watchlist: tokens the user asked to be warned about, and the rules for when to warn.
 * Pure functions, so the alert rules can be tested without a device.
 */
export type WatchLevel = 'low' | 'medium' | 'high' | 'unknown'

/** The slice of a safety report that the watchlist needs. */
export interface WatchSummary {
  address: string
  symbol: string | null
  name: string | null
  imageUrl: string | null
  liquidityUsd: number | null
  verdict: { level: WatchLevel; score: number | null }
  checks: { id: string; level: string; title: string }[]
}

/** What a token looked like when the user last heard about it. Alerts are measured against this. */
export interface WatchBaseline {
  level: WatchLevel
  score: number | null
  liquidityUsd: number | null
  /** Ids of the red-flag checks that were already showing. */
  dangers: string[]
}

export interface WatchAlert {
  at: number
  /** Notification title, which names the token. */
  title: string
  body: string
  /** The reason on its own, for the watchlist row where the token is already named. */
  note: string
}

export interface WatchedToken {
  address: string
  symbol: string | null
  name: string | null
  imageUrl: string | null
  addedAt: number
  /** Latest look. */
  level: WatchLevel
  score: number | null
  checkedAt: number
  baseline: WatchBaseline
  /** The most recent alert, until the user opens the report. */
  alert: WatchAlert | null
  lastAlertAt: number | null
}

/** Each watched token costs a report per check, so the list is kept short. */
export const MAX_WATCHED = 8
/** A token that keeps flapping does not notify more often than this, unless it becomes unsellable. */
export const ALERT_COOLDOWN_MS = 6 * 60 * 60_000
export const SCORE_DROP = 10
export const LIQUIDITY_DROP_PCT = 20
/** Id of the "can I sell it?" check. Losing the ability to sell always alerts. */
const EXIT_CHECK = 'exit'

const RANK: Record<WatchLevel, number> = { low: 0, unknown: 1, medium: 1, high: 2 }
const LEVEL_TEXT: Record<WatchLevel, string> = {
  low: 'No major red flags',
  medium: 'Be careful',
  high: 'High risk',
  unknown: 'Unknown',
}

const dangersOf = (summary: WatchSummary) => summary.checks.filter((c) => c.level === 'danger').map((c) => c.id)

const baselineOf = (summary: WatchSummary): WatchBaseline => ({
  level: summary.verdict.level,
  score: summary.verdict.score,
  liquidityUsd: summary.liquidityUsd,
  dangers: dangersOf(summary),
})

function compactUsd(value: number): string {
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`
  if (value >= 1e6) return `$${(value / 1e6).toFixed(2)}M`
  if (value >= 1e3) return `$${(value / 1e3).toFixed(1)}K`
  return `$${value.toFixed(0)}`
}

export const tokenLabel = (item: { symbol: string | null; name: string | null; address: string }) =>
  item.symbol ? `$${item.symbol}` : (item.name ?? `${item.address.slice(0, 4)}…${item.address.slice(-4)}`)

export function isWatched(list: WatchedToken[], address: string): boolean {
  return list.some((item) => item.address === address)
}

/** Start watching. Returns the list unchanged when it is full or the token is already on it. */
export function addWatch(list: WatchedToken[], summary: WatchSummary, now: number): WatchedToken[] {
  if (isWatched(list, summary.address) || list.length >= MAX_WATCHED) return list
  const entry: WatchedToken = {
    address: summary.address,
    symbol: summary.symbol,
    name: summary.name,
    imageUrl: summary.imageUrl,
    addedAt: now,
    level: summary.verdict.level,
    score: summary.verdict.score,
    checkedAt: now,
    baseline: baselineOf(summary),
    alert: null,
    lastAlertAt: null,
  }
  return [entry, ...list]
}

export function removeWatch(list: WatchedToken[], address: string): WatchedToken[] {
  return list.filter((item) => item.address !== address)
}

/** The user has opened the report, so the alert no longer needs to be shown as new. */
export function markSeen(list: WatchedToken[], address: string): WatchedToken[] {
  return list.map((item) => (item.address === address && item.alert ? { ...item, alert: null } : item))
}

/**
 * Decide whether a fresh look at a token is worth an alert, compared with its baseline.
 * The most serious reason wins: a new red flag, then a worse verdict, a score drop, a liquidity drop.
 */
export function detectAlert(item: WatchedToken, summary: WatchSummary, now: number): WatchAlert | null {
  const base = item.baseline
  const label = tokenLabel({ ...item, symbol: summary.symbol ?? item.symbol })
  const newDangers = summary.checks.filter((c) => c.level === 'danger' && !base.dangers.includes(c.id))
  const cannotSell = newDangers.find((c) => c.id === EXIT_CHECK)
  if (cannotSell) {
    return {
      at: now,
      title: `${label} can no longer be sold`,
      body: 'A buy can be priced but a sale cannot. Open TokenLens for the full report.',
      note: cannotSell.title,
    }
  }

  if (item.lastAlertAt !== null && now - item.lastAlertAt < ALERT_COOLDOWN_MS) return null

  const { level, score } = summary.verdict
  const scoreText =
    typeof base.score === 'number' && typeof score === 'number' && base.score !== score
      ? `Safety score ${base.score} → ${score}.`
      : typeof score === 'number'
        ? `Safety score ${score}.`
        : ''

  if (newDangers.length > 0) {
    return {
      at: now,
      title: `${label}: new red flag`,
      body: `${newDangers[0].title}. ${scoreText}`.trim(),
      note: newDangers[0].title,
    }
  }
  if (RANK[level] > RANK[base.level]) {
    const moved = typeof base.score === 'number' && typeof score === 'number' ? ` · score ${base.score} → ${score}` : ''
    return {
      at: now,
      title: `${label} is now "${LEVEL_TEXT[level]}"`,
      body: scoreText || 'Open TokenLens to see why.',
      note: `Now "${LEVEL_TEXT[level]}"${moved}`,
    }
  }
  if (typeof base.score === 'number' && typeof score === 'number' && base.score - score >= SCORE_DROP) {
    return { at: now, title: `${label} got riskier`, body: scoreText, note: `Score ${base.score} → ${score}` }
  }
  const before = base.liquidityUsd
  const after = summary.liquidityUsd
  if (typeof before === 'number' && typeof after === 'number' && before > 0) {
    const dropPct = ((before - after) / before) * 100
    if (dropPct >= LIQUIDITY_DROP_PCT) {
      return {
        at: now,
        title: `${label} liquidity fell ${dropPct.toFixed(0)}%`,
        body: `${compactUsd(before)} → ${compactUsd(after)}. Thin liquidity makes it harder to sell.`,
        note: `Liquidity fell ${dropPct.toFixed(0)}% to ${compactUsd(after)}`,
      }
    }
  }
  return null
}

/**
 * Fold a fresh look into a watched token. After an alert the baseline moves to the new state, so the
 * same change is not reported twice. Without one, the baseline only ever moves to the safer side,
 * so a slow slide still adds up to an alert.
 */
export function applyCheck(
  item: WatchedToken,
  summary: WatchSummary,
  now: number,
): { item: WatchedToken; alert: WatchAlert | null } {
  const alert = detectAlert(item, summary, now)
  const base = item.baseline
  const current = baselineOf(summary)
  const max = (a: number | null, b: number | null) =>
    typeof a === 'number' && typeof b === 'number' ? Math.max(a, b) : (b ?? a)
  const baseline: WatchBaseline = alert
    ? current
    : {
        level: RANK[current.level] < RANK[base.level] ? current.level : base.level,
        score: max(base.score, current.score),
        liquidityUsd: max(base.liquidityUsd, current.liquidityUsd),
        dangers: base.dangers.filter((id) => current.dangers.includes(id)),
      }
  return {
    alert,
    item: {
      ...item,
      symbol: summary.symbol ?? item.symbol,
      name: summary.name ?? item.name,
      imageUrl: summary.imageUrl ?? item.imageUrl,
      level: summary.verdict.level,
      score: summary.verdict.score,
      checkedAt: now,
      baseline,
      alert: alert ?? item.alert,
      lastAlertAt: alert ? now : item.lastAlertAt,
    },
  }
}
