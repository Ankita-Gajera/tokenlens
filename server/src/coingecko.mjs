/**
 * Thin client for the Coingecko API onchain endpoints (Solana network).
 * Docs: https://docs.coingecko.com/reference
 */
const BASES = {
  pro: { url: 'https://pro-api.coingecko.com/api/v3', header: 'x-cg-pro-api-key' },
  demo: { url: 'https://api.coingecko.com/api/v3', header: 'x-cg-demo-api-key' },
}

export class UpstreamError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function createCoingecko({ apiKey, plan = 'pro', fetchImpl = fetch, timeoutMs = 9000 }) {
  const base = BASES[plan] ?? BASES.pro

  async function get(path, params = {}) {
    const url = new URL(`${base.url}/onchain/networks/solana${path}`)
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) url.searchParams.set(key, String(value))
    }
    const headers = { accept: 'application/json' }
    if (apiKey) headers[base.header] = apiKey
    const response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(timeoutMs) })
    if (!response.ok) {
      throw new UpstreamError(response.status, `Coingecko API responded ${response.status} for ${path}`)
    }
    return response.json()
  }

  return {
    /** Price, FDV, market cap, total liquidity. */
    token: (address) => get(`/tokens/${address}`),
    /** Security data: mint/freeze authority, honeypot flag, holder distribution, GT score. */
    tokenInfo: (address) => get(`/tokens/${address}/info`),
    /** The token's pools, most liquid first, with the DEX each one lives on. */
    tokenPools: (address) => get(`/tokens/${address}/pools`, { include: 'dex', sort: 'h24_volume_usd_liquidity_desc' }),
    /** Largest holders (Analyst plan and above). */
    topHolders: (address) => get(`/tokens/${address}/top_holders`, { holders: 10 }),
    /** Last 300 trades in the past 24h for one pool, with buy/sell seen from `tokenAddress`. */
    poolTrades: (poolAddress, tokenAddress) => get(`/pools/${poolAddress}/trades`, { token: tokenAddress }),
    /** Hourly candles for the last 3 days from the token's most liquid pool (Analyst plan and above). */
    tokenOhlcv: (address) => get(`/tokens/${address}/ohlcv/hour`, { aggregate: 1, limit: 72 }),
    /** Same candles from one pool, priced from `tokenAddress`. Works on every plan. */
    poolOhlcv: (poolAddress, tokenAddress) =>
      get(`/pools/${poolAddress}/ohlcv/hour`, { aggregate: 1, limit: 72, token: tokenAddress }),
    /** Price and liquidity for up to 50 tokens in one call (Analyst plan and above). */
    tokensMulti: (addresses) => get(`/tokens/multi/${addresses.join(',')}`),
  }
}
