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
  ) {
    super(message)
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!AppConfig.apiUrl) {
    throw new ApiError(0, 'The app is not configured with a server URL (EXPO_PUBLIC_API_URL).')
  }
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 35_000)
  let response: Response
  try {
    response = await fetch(`${AppConfig.apiUrl}${path}`, { ...init, signal: controller.signal })
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection and try again.')
  } finally {
    clearTimeout(timeout)
  }
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(response.status, body?.error ?? `Server error (${response.status})`)
  }
  return body as T
}

export const api = {
  scan: (address: string) => request<ScanReport>(`/v1/scan/${address}`),
  order: (input: { mint: string; taker: string; lamports: number }) =>
    request<SwapOrder>(`/v1/order?mint=${input.mint}&taker=${input.taker}&lamports=${input.lamports}`),
  execute: (input: { signedTransaction: string; requestId: string }) =>
    request<SwapResult>('/v1/execute', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    }),
}
