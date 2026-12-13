/**
 * Request handler for the TokenLens proxy, written against the standard
 * Request/Response API so it runs on Node (see server.mjs) or any edge runtime.
 *
 *   GET  /health
 *   GET  /.well-known/assetlinks.json -> Digital Asset Links, so wallets can verify the app's identity
 *   GET  /icon.png                    -> app icon shown by the wallet when connecting
 *   GET  /v1/scan/:address           -> plain-language risk report (Coingecko API, plus a Jupiter sell
 *                                       check and the token's on-chain rules from Solana)
 *   GET  /v1/order?mint&amount&taker[&pay=SOL|SKR][&slippageBps] -> quote + unsigned swap tx (Jupiter)
 *        (`lamports` is accepted as the old name for `amount`; amounts are in the pay token's smallest unit)
 *   GET  /v1/xray/:address           -> read a wallet from Solana and risk-check its holdings
 *   POST /v1/xray {holdings:[{mint, amount}], solAmount} -> risk overview of a whole wallet
 *   GET  /v1/cleanup/:address        -> empty token accounts and no-market tokens the owner can close
 *   GET  /v1/blockhash               -> recent blockhash and minContextSlot for wallet signing
 *   GET  /v1/tx-status?signatures=a,b -> confirmation state of transactions
 *   GET  /v1/seeker/nonce            -> single-use Sign In With Solana payload
 *   POST /v1/seeker/verify {address, signedMessage, signature} -> Seeker Genesis Token check
 *   GET  /v1/seeker/mint/:mint       -> whether a mint is a Seeker Genesis Token
 *   POST /v1/execute {signedTransaction, requestId}  -> lands the signed swap (Jupiter)
 */
import { isSolanaAddress } from './address.mjs'
import { UpstreamError } from './coingecko.mjs'
import { probeRoundTrip } from './exit-check.mjs'
import { SKR_MINT, SOL_MINT } from './jupiter.mjs'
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
  solana = null,
  seeker = null,
  icon = null,
  assetLinks = null,
  xrayScanLimit = 10,
  seekerScanLimit = 25,
  cleanupLimit = 40,
  xrayMinValueUsd = 1,
  cacheTtlMs = 45_000,
  exitCacheTtlMs = 10 * 60_000,
  exitRetryMs = 60_000,
  exitDeadlineMs = 4500,
  chainDeadlineMs = 4000,
  rateLimitPerMinute = 40,
  xrayPerMinute = 60,
  now = () => Date.now(),
}) {
  const cache = new Map()
  const exitCache = new Map()
  const hits = new Map()

  /** Resolve to null instead of waiting longer than `ms` for a nice-to-have lookup. */
  function within(ms, promise) {
    let timer
    const deadline = new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), ms)
    })
    return Promise.race([promise.catch(() => null), deadline]).finally(() => clearTimeout(timer))
  }

  /** The sell probe costs two Jupiter quotes, so its answer is kept longer than the report itself. */
  async function roundTripFor(address) {
    const cached = exitCache.get(address)
    // An unanswered probe (rate limit, outage) is not retried straight away, to leave room for real swaps.
    if (cached && now() - cached.at < (cached.result ? exitCacheTtlMs : exitRetryMs)) return cached.result
    const result = await probeRoundTrip(jupiter, address, { deadlineMs: exitDeadlineMs })
    exitCache.delete(address)
    exitCache.set(address, { at: now(), result })
    if (exitCache.size > 500) exitCache.delete(exitCache.keys().next().value)
    return result
  }

  /** On-chain token rules. A missing or slow RPC only means those checks are left out. */
  const chainFor = (address) =>
    typeof solana?.mintInfo === 'function' ? within(chainDeadlineMs, solana.mintInfo(address)) : Promise.resolve(null)

  // Wallet X-ray fans out into many Coingecko calls, so it also has a cap across all callers,
  // which holds even if someone rotates or spoofs addresses to get around the per-IP limit.
  let xrayWindow = { start: 0, count: 0 }
  function xrayBusy() {
    const t = now()
    if (t - xrayWindow.start > 60_000) xrayWindow = { start: t, count: 0 }
    xrayWindow.count += 1
    return xrayWindow.count > xrayPerMinute
  }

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

  /**
   * `withExit` adds the "can I sell it?" probe. Wallet X-ray scans many tokens at once and skips it,
   * so a report cached without the probe is not reused when a full report is asked for.
   */
  async function scan(address, { withExit = true } = {}) {
    const cached = cache.get(address)
    if (cached && now() - cached.at < cacheTtlMs && (!withExit || cached.exitTried)) return cached.report

    const missing = []
    let token
    try {
      token = await coingecko.token(address)
    } catch (error) {
      if (error instanceof UpstreamError && error.status === 404) token = null
      else throw error
    }

    let raw
    if (!token) {
      raw = { address, token: null }
    } else {
      // Both run alongside the Coingecko calls, each with its own deadline, so they never hold a report up for long.
      // Wallet X-ray never starts a probe of its own, but reuses a recent one so both screens agree.
      const knownExit = exitCache.get(address)
      const roundTripPromise = withExit
        ? roundTripFor(address)
        : Promise.resolve(knownExit?.result && now() - knownExit.at < exitCacheTtlMs ? knownExit.result : null)
      const chainPromise = chainFor(address)
      const [info, pools, holders, tokenCandles] = await Promise.all([
        optional('token_info', missing, () => coingecko.tokenInfo(address)),
        optional('pools', missing, () => coingecko.tokenPools(address)),
        optional('top_holders', missing, () => coingecko.topHolders(address)),
        coingecko.tokenOhlcv(address).catch(() => null),
      ])
      const mainPool = [...(pools?.data ?? [])].sort(
        (a, b) => Number(b.attributes?.reserve_in_usd ?? 0) - Number(a.attributes?.reserve_in_usd ?? 0),
      )[0]
      const [trades, poolCandles, chain, roundTrip] = await Promise.all([
        mainPool ? optional('trades', missing, () => coingecko.poolTrades(mainPool.attributes.address, address)) : null,
        // The token-level chart needs a paid plan; the pool-level one works everywhere.
        !tokenCandles && mainPool
          ? optional('chart', missing, () => coingecko.poolOhlcv(mainPool.attributes.address, address))
          : null,
        chainPromise,
        roundTripPromise,
      ])
      raw = { address, token, info, pools, holders, trades, ohlcv: tokenCandles ?? poolCandles, chain, roundTrip }
    }
    const at = now()
    const report = buildReport(raw, at)
    report.missing = missing
    cache.set(address, { at, report, exitTried: withExit })
    if (cache.size > 500) cache.delete(cache.keys().next().value)
    return report
  }

  /** Run `fn` over `items` with at most `limit` in flight, so a big wallet cannot burst the API. */
  async function mapLimited(items, limit, fn) {
    const results = new Array(items.length)
    let next = 0
    async function worker() {
      while (next < items.length) {
        const index = next++
        results[index] = await fn(items[index])
      }
    }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
    return results
  }

  /**
   * Wallet X-ray: price every holding in one or two calls, then run the full risk scan
   * on the most valuable ones. Read-only: the app sends public balances, nothing is signed.
   */
  async function xray(holdings, solAmount, scanLimit = xrayScanLimit) {
    const amounts = new Map()
    for (const holding of holdings) amounts.set(holding.mint, (amounts.get(holding.mint) ?? 0) + holding.amount)
    if (solAmount > 0) amounts.set(SOL_MINT, (amounts.get(SOL_MINT) ?? 0) + solAmount)
    const mints = [...amounts.keys()]

    const market = new Map()
    try {
      for (let i = 0; i < mints.length; i += 50) {
        const page = await coingecko.tokensMulti(mints.slice(i, i + 50))
        for (const item of page?.data ?? []) {
          const a = item.attributes ?? {}
          if (a.address) market.set(a.address, a)
        }
      }
    } catch (error) {
      if (error instanceof UpstreamError && error.status === 429) throw error
      // The batch endpoint needs a paid plan. Fall back to pricing tokens one at a time.
      market.clear()
      await mapLimited(mints.slice(0, 25), 4, async (mint) => {
        const single = await coingecko.token(mint).catch(() => null)
        const a = single?.data?.attributes
        if (a?.address) market.set(a.address, a)
      })
    }

    const tokens = mints.map((mint) => {
      const a = market.get(mint)
      const amount = amounts.get(mint)
      const priceUsd = a?.price_usd == null ? null : Number(a.price_usd)
      return {
        mint,
        isNative: mint === SOL_MINT,
        symbol: mint === SOL_MINT ? 'SOL' : (a?.symbol ?? null),
        name: mint === SOL_MINT ? 'Solana' : (a?.name ?? null),
        imageUrl: a?.image_url ?? null,
        amount,
        priceUsd,
        valueUsd: priceUsd === null ? null : priceUsd * amount,
        liquidityUsd: a?.total_reserve_in_usd == null ? null : Number(a.total_reserve_in_usd),
        listed: Boolean(a),
        verdict: null,
        topIssue: null,
      }
    })
    tokens.sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1))

    const toScan = tokens
      .filter((t) => t.listed && !t.isNative && (t.valueUsd ?? 0) >= xrayMinValueUsd)
      .slice(0, scanLimit)
    await mapLimited(toScan, 3, async (token) => {
      try {
        const report = await scan(token.mint, { withExit: false })
        if (!report.found) return
        token.verdict = { level: report.verdict.level, score: report.verdict.score, headline: report.verdict.headline }
        const worst =
          report.checks.find((c) => c.level === 'danger') ?? report.checks.find((c) => c.level === 'warn' && !c.soft)
        token.topIssue = worst?.title ?? null
      } catch {
        // Leave this holding unscanned; the app offers a tap-through to scan it on its own.
      }
    })

    const sum = (list) => list.reduce((total, t) => total + (t.valueUsd ?? 0), 0)
    const byLevel = (level) => tokens.filter((t) => t.verdict?.level === level)
    return {
      totalValueUsd: sum(tokens),
      highRiskUsd: sum(byLevel('high')),
      cautionUsd: sum(byLevel('medium')),
      lowRiskUsd: sum(byLevel('low')) + sum(tokens.filter((t) => t.isNative)),
      scannedCount: tokens.filter((t) => t.verdict).length,
      unlistedCount: tokens.filter((t) => !t.listed).length,
      tokens,
      fetchedAt: new Date(now()).toISOString(),
    }
  }

  /**
   * Wallet clean-up candidates. Two kinds only: empty token accounts (closing them returns the
   * rent to the owner) and tokens with no market on any DEX Coingecko tracks (typically spam
   * airdrops). Anything with a market, NFTs, frozen accounts and accounts the owner cannot close
   * are never offered.
   */
  async function cleanup(address) {
    const accounts = await solana.tokenAccounts(address)
    const closable = accounts.filter(
      (a) => !a.frozen && !a.blocked && (a.closeAuthority === null || a.closeAuthority === address),
    )
    const empty = closable.filter((a) => a.amount === '0')
    const holding = closable.filter((a) => a.amount !== '0' && a.decimals > 0)

    let pricingUnavailable = false
    const listed = new Set()
    const mints = [...new Set(holding.map((a) => a.mint))].slice(0, 150)
    try {
      for (let i = 0; i < mints.length; i += 50) {
        const page = await coingecko.tokensMulti(mints.slice(i, i + 50))
        for (const item of page?.data ?? []) if (item.attributes?.address) listed.add(item.attributes.address)
      }
    } catch {
      // Without market data we cannot tell spam from real tokens, so only empty accounts are offered.
      pricingUnavailable = true
    }
    const noMarket = pricingUnavailable ? [] : holding.filter((a) => mints.includes(a.mint) && !listed.has(a.mint))

    const candidates = [
      ...empty.map((a) => ({ ...a, kind: 'empty' })),
      ...noMarket.map((a) => ({ ...a, kind: 'no_market' })),
    ]
      .slice(0, cleanupLimit)
      .map(({ closeAuthority, blocked, frozen, ...rest }) => rest)
    return {
      candidates,
      totalLamports: candidates.reduce((sum, c) => sum + c.lamports, 0),
      pricingUnavailable,
      moreAvailable: empty.length + noMarket.length > candidates.length,
    }
  }

  /** Decode one path segment; malformed escapes become an invalid address instead of a 500. */
  const segment = (value) => {
    try {
      return decodeURIComponent(value)
    } catch {
      return ''
    }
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
    // Wallets verify the app's Mobile Wallet Adapter identity against this file.
    if (path === '/.well-known/assetlinks.json' && assetLinks) {
      return json(200, assetLinks, { 'cache-control': 'public, max-age=3600' })
    }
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
        const address = segment(scanMatch[1])
        if (!isSolanaAddress(address)) return json(400, { error: 'That is not a valid Solana address.' })
        return json(200, await scan(address), { 'cache-control': 'public, max-age=30' })
      }

      if (path === '/v1/order' && request.method === 'GET') {
        const mint = url.searchParams.get('mint')
        const taker = url.searchParams.get('taker')
        const lamports = Number(url.searchParams.get('amount') ?? url.searchParams.get('lamports'))
        const pay = (url.searchParams.get('pay') ?? 'SOL').toUpperCase()
        const inputMint = { SOL: SOL_MINT, SKR: SKR_MINT }[pay]
        if (!inputMint) return json(400, { error: 'pay must be SOL or SKR.' })
        if (inputMint === mint) return json(400, { error: 'You cannot pay with the token you are buying.' })
        const slippageRaw = url.searchParams.get('slippageBps')
        const slippageBps = slippageRaw === null ? undefined : Number(slippageRaw)
        if (!isSolanaAddress(mint) || !isSolanaAddress(taker))
          return json(400, { error: 'mint and taker must be Solana addresses.' })
        if (!Number.isSafeInteger(lamports) || lamports <= 0)
          return json(400, { error: 'amount must be a positive integer.' })
        if (slippageBps !== undefined && (!Number.isInteger(slippageBps) || slippageBps < 1 || slippageBps > 5000)) {
          return json(400, { error: 'slippageBps must be between 1 and 5000.' })
        }
        return json(
          200,
          await jupiter.order({ inputMint, outputMint: mint, amountLamports: lamports, taker, slippageBps }),
        )
      }

      // Lightweight cards for the home screen: symbol, name, logo and price for a few tokens.
      if (path === '/v1/tokens' && request.method === 'GET') {
        const mints = [...new Set((url.searchParams.get('mints') ?? '').split(',').filter(Boolean))]
        if (mints.length === 0 || mints.length > 12 || !mints.every(isSolanaAddress)) {
          return json(400, { error: 'Send 1 to 12 valid token addresses in "mints".' })
        }
        const page = await coingecko.tokensMulti(mints)
        const found = new Map((page?.data ?? []).map((item) => [item.attributes?.address, item.attributes]))
        return json(
          200,
          {
            tokens: mints.map((mint) => {
              const a = found.get(mint)
              return {
                mint,
                symbol: a?.symbol ?? null,
                name: a?.name ?? null,
                imageUrl: a?.image_url && a.image_url !== 'missing.png' ? a.image_url : null,
                priceUsd: a?.price_usd == null ? null : Number(a.price_usd),
              }
            }),
          },
          { 'cache-control': 'public, max-age=60' },
        )
      }

      const xrayMatch = path.match(/^\/v1\/xray\/([^/]+)$/)
      if (xrayMatch && request.method === 'GET') {
        const address = segment(xrayMatch[1])
        if (!isSolanaAddress(address)) return json(400, { error: 'That is not a valid Solana address.' })
        if (xrayBusy())
          return json(503, { error: 'Wallet X-ray is busy. Try again in a minute.' }, { 'retry-after': '60' })
        let wallet
        try {
          if (!solana) throw new UpstreamError(502, 'not configured')
          wallet = await solana.readHoldings(address)
        } catch {
          // The app reads the balances itself and retries through POST /v1/xray.
          return json(502, { error: 'Could not read this wallet from Solana right now.', code: 'rpc_unavailable' })
        }
        if (wallet.holdings.length === 0 && wallet.solAmount === 0) return json(200, { empty: true })
        const skipped = Math.max(0, wallet.holdings.length - 80)
        // Seeker perk: verified Seeker Genesis Token holders get a deeper check of their own wallet.
        const seekerVerified = Boolean(seeker?.isVerified(address))
        const report = await xray(
          wallet.holdings.slice(0, 80),
          wallet.solAmount,
          seekerVerified ? seekerScanLimit : xrayScanLimit,
        )
        return json(200, { empty: false, skipped, report, seekerVerified })
      }

      if (path === '/v1/xray' && request.method === 'POST') {
        const body = await request.json().catch(() => null)
        const holdings = body?.holdings
        const solAmount = body?.solAmount ?? 0
        const validAmount = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0
        if (!Array.isArray(holdings) || holdings.length > 80 || !validAmount(solAmount)) {
          return json(400, { error: 'holdings must be a list of at most 80 tokens.' })
        }
        if (!holdings.every((h) => h && isSolanaAddress(h.mint) && validAmount(h.amount))) {
          return json(400, { error: 'Each holding needs a valid mint address and a non-negative amount.' })
        }
        if (holdings.length === 0 && solAmount === 0) return json(400, { error: 'This wallet has nothing to scan.' })
        if (xrayBusy())
          return json(503, { error: 'Wallet X-ray is busy. Try again in a minute.' }, { 'retry-after': '60' })
        return json(200, await xray(holdings, solAmount))
      }

      const cleanupMatch = path.match(/^\/v1\/cleanup\/([^/]+)$/)
      if (cleanupMatch && request.method === 'GET') {
        const address = segment(cleanupMatch[1])
        if (!isSolanaAddress(address)) return json(400, { error: 'That is not a valid Solana address.' })
        if (!solana) return json(502, { error: 'Solana access is not configured on the server.' })
        return json(200, await cleanup(address))
      }

      if (path === '/v1/blockhash' && request.method === 'GET') {
        if (!solana) return json(502, { error: 'Solana access is not configured on the server.' })
        return json(200, await solana.latestBlockhash())
      }

      if (path === '/v1/tx-status' && request.method === 'GET') {
        const signatures = (url.searchParams.get('signatures') ?? '').split(',').filter(Boolean)
        if (
          signatures.length === 0 ||
          signatures.length > 20 ||
          !signatures.every((s) => /^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(s))
        ) {
          return json(400, { error: 'signatures must be 1 to 20 transaction signatures.' })
        }
        if (!solana) return json(502, { error: 'Solana access is not configured on the server.' })
        return json(200, { statuses: await solana.signatureStatuses(signatures) })
      }

      if (path.startsWith('/v1/seeker/') && !seeker) {
        return json(502, { error: 'Seeker verification is not configured on the server.' })
      }

      if (path === '/v1/seeker/nonce' && request.method === 'GET') {
        return json(200, seeker.issueNonce(url.host, `${url.protocol}//${url.host}`), { 'cache-control': 'no-store' })
      }

      if (path === '/v1/seeker/verify' && request.method === 'POST') {
        const body = await request.json().catch(() => null)
        const fields = ['address', 'signedMessage', 'signature']
        if (!body || !fields.every((f) => typeof body[f] === 'string' && body[f].length > 0 && body[f].length < 4000)) {
          return json(400, { error: 'address, signedMessage and signature are required.' })
        }
        // Only the three expected fields are passed on: the domain must come from this request,
        // never from the body, or a sign-in message made for another site could be accepted.
        const { address, signedMessage, signature } = body
        return json(200, await seeker.verify({ address, signedMessage, signature, domain: url.host }))
      }

      const sgtMatch = path.match(/^\/v1\/seeker\/mint\/([^/]+)$/)
      if (sgtMatch && request.method === 'GET') {
        const mint = segment(sgtMatch[1])
        if (!isSolanaAddress(mint)) return json(400, { error: 'That is not a valid Solana address.' })
        return json(200, { mint, isSeekerGenesisToken: await seeker.isSgtMint(mint) })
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
