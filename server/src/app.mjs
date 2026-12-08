/**
 * Request handler for the TokenLens proxy, written against the standard
 * Request/Response API so it runs on Node (see server.mjs) or any edge runtime.
 *
 *   GET  /health
 *   GET  /icon.png                    -> app icon shown by the wallet when connecting
 *   GET  /v1/scan/:address           -> plain-language risk report (Coingecko API)
 *   GET  /v1/order?mint&lamports&taker[&slippageBps] -> quote + unsigned swap tx (Jupiter)
 *   POST /v1/execute {signedTransaction, requestId}  -> lands the signed swap (Jupiter)
 */
import { isSolanaAddress } from './address.mjs'
import { UpstreamError } from './coingecko.mjs'
import { buildReport } from './risk.mjs'

const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', ...headers },
  })

/** Run a call that is allowed to fail (plan-gated or flaky endpoint) and record why. */
async function optional(label, missing, fn) {
  try {
    return await fn()
  } catch (error) {
    missing.push({ source: label, status: error instanceof UpstreamError ? error.status : 0 })
    return null
  }
}

export function createApp({
  coingecko,
  jupiter,
  icon = null,
  cacheTtlMs = 45_000,
  rateLimitPerMinute = 40,
  now = () => Date.now(),
}) {
  const cache = new Map()
  const hits = new Map()

  function limited(ip) {
    const t = now()
    const entry = hits.get(ip)
    if (!entry || t - entry.start > 60_000) {
      hits.set(ip, { start: t, count: 1 })
      if (hits.size > 5000) for (const [key, value] of hits) if (t - value.start > 60_000) hits.delete(key)
      return false
    }
    entry.count += 1
    return entry.count > rateLimitPerMinute
  }

  async function scan(address) {
    const cached = cache.get(address)
    if (cached && now() - cached.at < cacheTtlMs) return cached.report

    const missing = []
    let token
    try {
      token = await coingecko.token(address)
    } catch (error) {
      if (error instanceof UpstreamError && error.status === 404) token = null
      else throw error
    }

    let report
    if (!token) {
      report = buildReport({ address, token: null }, now())
    } else {
      const [info, pools, holders] = await Promise.all([
        optional('token_info', missing, () => coingecko.tokenInfo(address)),
        optional('pools', missing, () => coingecko.tokenPools(address)),
        optional('top_holders', missing, () => coingecko.topHolders(address)),
      ])
      const mainPool = [...(pools?.data ?? [])].sort(
        (a, b) => Number(b.attributes?.reserve_in_usd ?? 0) - Number(a.attributes?.reserve_in_usd ?? 0),
      )[0]
      const trades = mainPool
        ? await optional('trades', missing, () => coingecko.poolTrades(mainPool.attributes.address, address))
        : null
      report = buildReport({ address, token, info, pools, holders, trades }, now())
    }
    report.missing = missing
    cache.set(address, { at: now(), report })
    if (cache.size > 500) cache.delete(cache.keys().next().value)
    return report
  }

  return async function handle(request, { ip = 'unknown' } = {}) {
    const url = new URL(request.url)
    const path = url.pathname.replace(/\/+$/, '') || '/'

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': 'content-type',
          'access-control-allow-methods': 'GET,POST,OPTIONS',
        },
      })
    }
    if (path === '/' || path === '/health') return json(200, { ok: true, service: 'tokenlens-proxy' })
    // App icon for the wallet's connect screen (Mobile Wallet Adapter identity.icon).
    if (path === '/icon.png' && icon) {
      return new Response(icon, {
        status: 200,
        headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' },
      })
    }
    if (limited(ip)) return json(429, { error: 'Too many requests. Try again in a minute.' }, { 'retry-after': '60' })

    try {
      const scanMatch = path.match(/^\/v1\/scan\/([^/]+)$/)
      if (scanMatch && request.method === 'GET') {
        const address = decodeURIComponent(scanMatch[1])
        if (!isSolanaAddress(address)) return json(400, { error: 'That is not a valid Solana address.' })
        return json(200, await scan(address), { 'cache-control': 'public, max-age=30' })
      }

      if (path === '/v1/order' && request.method === 'GET') {
        const mint = url.searchParams.get('mint')
        const taker = url.searchParams.get('taker')
        const lamports = Number(url.searchParams.get('lamports'))
        const slippageRaw = url.searchParams.get('slippageBps')
        const slippageBps = slippageRaw === null ? undefined : Number(slippageRaw)
        if (!isSolanaAddress(mint) || !isSolanaAddress(taker))
          return json(400, { error: 'mint and taker must be Solana addresses.' })
        if (!Number.isSafeInteger(lamports) || lamports <= 0)
          return json(400, { error: 'lamports must be a positive integer.' })
        if (slippageBps !== undefined && (!Number.isInteger(slippageBps) || slippageBps < 1 || slippageBps > 5000)) {
          return json(400, { error: 'slippageBps must be between 1 and 5000.' })
        }
        return json(200, await jupiter.order({ outputMint: mint, amountLamports: lamports, taker, slippageBps }))
      }

      if (path === '/v1/execute' && request.method === 'POST') {
        const body = await request.json().catch(() => null)
        if (!body || typeof body.signedTransaction !== 'string' || typeof body.requestId !== 'string') {
          return json(400, { error: 'signedTransaction and requestId are required.' })
        }
        if (body.signedTransaction.length > 4000) return json(400, { error: 'signedTransaction is too large.' })
        return json(
          200,
          await jupiter.execute({ signedTransaction: body.signedTransaction, requestId: body.requestId }),
        )
      }

      return json(404, { error: 'Not found' })
    } catch (error) {
      if (error instanceof UpstreamError) {
        if (error.status === 429)
          return json(503, { error: 'The data provider is rate limiting us. Try again shortly.' })
        if (error.status === 401 || error.status === 403)
          return json(502, { error: 'The server’s API key was rejected by the data provider.' })
        if (error.status === 422) return json(422, { error: error.message })
        return json(502, { error: error.message })
      }
      if (error instanceof TypeError && error.message === 'fetch failed')
        return json(502, { error: 'Could not reach the data provider.' })
      if (error?.name === 'TimeoutError') return json(504, { error: 'The data provider took too long to respond.' })
      console.error(error)
      return json(500, { error: 'Unexpected server error.' })
    }
  }
}
