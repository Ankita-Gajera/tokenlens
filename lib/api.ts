import { AppConfig } from '@/constants/app-config'

export type CheckLevel = 'ok' | 'warn' | 'danger' | 'unknown'
export type VerdictLevel = 'low' | 'medium' | 'high' | 'unknown'

export interface RiskCheck {
  id: string
  level: CheckLevel
  title: string
  detail: string
}

export interface PoolSummary {
  address: string
  name: string
  dex: string | null
  liquidityUsd: number | null
  createdAt: string | null
  volume24hUsd: number | null
  priceChange24hPct: number | null
  lockedLiquidityPct: number | null
}

export interface HolderRow {
  rank: number
  address: string
  label: string | null
  percentage: number | null
  valueUsd: number | null
}

export interface TradeStats {
  count: number
  buys: number
  sells: number
  buyVolumeUsd: number
  sellVolumeUsd: number
  sellSharePct: number | null
  largestSellUsd: number
  since: string | null
}

export interface PriceChart {
  interval: 'hour'
  points: { t: number; price: number }[]
  high: number
  low: number
  changePct: number
}

export interface WhaleTrade {
  kind: 'buy' | 'sell'
  usd: number
  at: string | null
  wallet: string | null
  txHash: string | null
}

export interface WhaleMoves {
  largest: WhaleTrade[]
  topSeller: { wallet: string; usd: number; sharePct: number | null } | null
}

export interface XrayToken {
  mint: string
  isNative: boolean
  symbol: string | null
  name: string | null
  imageUrl: string | null
  amount: number
  priceUsd: number | null
  valueUsd: number | null
  liquidityUsd: number | null
  listed: boolean
  verdict: { level: VerdictLevel; score: number | null; headline: string } | null
  topIssue: string | null
}

export interface XrayReport {
  totalValueUsd: number
  highRiskUsd: number
  cautionUsd: number
  lowRiskUsd: number
  scannedCount: number
  unlistedCount: number
  tokens: XrayToken[]
  fetchedAt: string
}

export interface ScanReport {
  address: string
  found: boolean
  name: string | null
  symbol: string | null
  decimals: number | null
  imageUrl: string | null
  verified: boolean
  coingeckoCoinId: string | null
  priceUsd: number | null
  fdvUsd: number | null
  marketCapUsd: number | null
  liquidityUsd: number | null
  volume24hUsd: number | null
  priceChange24hPct: number | null
  gtScore: number | null
  verdict: { level: VerdictLevel; score: number | null; headline: string; summary: string }
  checks: RiskCheck[]
  pools: PoolSummary[]
  holders: { count: number | null; top10Pct: number | null; top: HolderRow[] }
  trades: TradeStats | null
  whales: WhaleMoves | null
  chart: PriceChart | null
  fetchedAt: string
  missing: { source: string; status: number }[]
}

export interface SwapOrder {
  transaction: string
  requestId: string
  inAmount: string
  outAmount: string
  otherAmountThreshold: string | null
  slippageBps: number | null
  priceImpactPct: number | null
  router: string | null
  routeLabels: string[]
}

export interface SwapResult {
  status: 'Success' | 'Failed'
  signature: string | null
  error: string | null
  code: number | null
  outputAmount: string | null
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** The server is still starting: it answered with a non-JSON "waking up" page. Worth retrying. */
    public waking = false,
    /** Machine-readable reason from the server, when it sends one. */
    public code: string | null = null,
  ) {
    super(message)
  }
}

export const isServerWaking = (error: unknown) => error instanceof ApiError && error.waking

// The proxy runs on a free instance that sleeps when idle and can take up to a minute to wake.
const REQUEST_TIMEOUT_MS = 75_000

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!AppConfig.apiUrl) {
    throw new ApiError(0, 'The app is not configured with a server URL (EXPO_PUBLIC_API_URL).')
  }
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let response: Response
  try {
    response = await fetch(`${AppConfig.apiUrl}${path}`, {
      ...init,
      headers: { accept: 'application/json', ...(init?.headers as Record<string, string> | undefined) },
      signal: controller.signal,
    })
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection and try again.')
  } finally {
    clearTimeout(timeout)
  }
  const body = await response.json().catch(() => null)
  if (body === null || typeof body !== 'object') {
    // While a sleeping free instance starts, the host can answer with an HTML holding page.
    throw new ApiError(response.ok ? 503 : response.status, 'The server is starting up. Please wait a moment.', true)
  }
  if (!response.ok) {
    throw new ApiError(response.status, body.error ?? `Server error (${response.status})`, false, body.code ?? null)
  }
  return body as T
}

/**
 * Fire-and-forget request that wakes the proxy while the user is still connecting their wallet,
 * so the first scan does not wait for a cold start. Failures are ignored.
 */
export function warmUpServer() {
  if (!AppConfig.apiUrl) return
  fetch(`${AppConfig.apiUrl}/health`).catch(() => {})
}

export const api = {
  scan: (address: string) => request<ScanReport>(`/v1/scan/${address}`),
  /** The server reads the wallet from Solana itself. Fails with code `rpc_unavailable` if it cannot. */
  xrayAddress: (address: string) =>
    request<{ empty: true } | { empty: false; skipped: number; report: XrayReport }>(`/v1/xray/${address}`),
  xray: (input: { holdings: { mint: string; amount: number }[]; solAmount: number }) =>
    request<XrayReport>('/v1/xray', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    }),
  order: (input: { mint: string; taker: string; lamports: number }) =>
    request<SwapOrder>(`/v1/order?mint=${input.mint}&taker=${input.taker}&lamports=${input.lamports}`),
  execute: (input: { signedTransaction: string; requestId: string }) =>
    request<SwapResult>('/v1/execute', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    }),
}
