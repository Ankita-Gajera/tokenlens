import test from 'node:test'
import assert from 'node:assert/strict'
import { buildReport } from '../src/risk.mjs'
import { isSolanaAddress } from '../src/address.mjs'
import { createApp } from '../src/app.mjs'
import { UpstreamError } from '../src/coingecko.mjs'

const ADDRESS = '8J69rbLTzWWgUJziFY8jeu5tDwEPBwUz4pKBMr5rpump'
const NOW = Date.parse('2026-12-07T00:00:00Z')

function fixture(overrides = {}) {
  const o = {
    mint: 'no',
    freeze: 'no',
    honeypot: 'unknown',
    liquidity: '900000',
    top10: '18.5',
    dev: '1.2',
    created: '2025-11-03T20:41:29Z',
    coinId: null,
    sells: 50,
    buys: 50,
    ...overrides,
  }
  const trade = (kind, usd) => ({
    type: 'trade',
    attributes: { kind, volume_in_usd: String(usd), block_timestamp: '2026-12-06T20:00:00Z' },
  })
  return {
    address: ADDRESS,
    token: {
      data: {
        id: `solana_${ADDRESS}`,
        type: 'token',
        attributes: {
          address: ADDRESS,
          name: 'Wojak',
          symbol: 'WOJAK',
          coingecko_coin_id: o.coinId,
          price_usd: '0.0021',
          fdv_usd: '2107721',
          total_reserve_in_usd: o.liquidity,
          volume_usd: { h24: '235212' },
          market_cap_usd: '2107721',
        },
      },
    },
    info: {
      data: {
        attributes: {
          gt_score: 72.7,
          gt_verified: true,
          mint_authority: o.mint,
          freeze_authority: o.freeze,
          is_honeypot: o.honeypot,
          holders: { count: 19901, distribution_percentage: { top_10: o.top10, rest: '50' } },
          developer_holding_percentage: o.dev,
        },
      },
    },
    pools: {
      data: [
        {
          id: 'solana_POOL',
          type: 'pool',
          attributes: {
            address: 'POOL',
            name: 'WOJAK / SOL',
            pool_created_at: o.created,
            reserve_in_usd: o.liquidity,
            volume_usd: { h24: '1000' },
            price_change_percentage: { h24: '-4.2' },
            transactions: { h24: { buys: 1, sells: 1 } },
          },
          relationships: { base_token: { data: { id: `solana_${ADDRESS}` } }, dex: { data: { id: 'raydium' } } },
        },
      ],
      included: [{ id: 'raydium', type: 'dex', attributes: { name: 'Raydium' } }],
    },
    holders: {
      data: {
        attributes: { holders: [{ rank: 1, address: 'u6PJ', label: 'Wallet 1', percentage: '9.1', value: '100' }] },
      },
    },
    trades: { data: [...Array(o.sells).fill(trade('sell', 100)), ...Array(o.buys).fill(trade('buy', 100))] },
  }
}
const check = (report, id) => report.checks.find((c) => c.id === id)

test('a healthy, established token is low risk', () => {
  const report = buildReport(fixture(), NOW)
  assert.equal(report.verdict.level, 'low')
  assert.equal(report.verdict.score, 100)
  assert.equal(check(report, 'mint').level, 'ok')
  assert.equal(check(report, 'age').level, 'ok')
  assert.equal(report.pools[0].dex, 'Raydium')
  assert.equal(report.priceChange24hPct, -4.2)
  assert.equal(report.holders.top[0].percentage, 9.1)
})

test('an active mint authority on an unlisted token is high risk on its own', () => {
  const report = buildReport(fixture({ mint: 'yes' }), NOW)
  assert.equal(check(report, 'mint').level, 'danger')
  assert.equal(report.verdict.level, 'high')
})

test('a Coingecko-listed issuer that can mint is only a warning', () => {
  const report = buildReport(fixture({ mint: 'yes', freeze: 'yes', coinId: 'usd-coin' }), NOW)
  assert.equal(check(report, 'mint').level, 'warn')
  assert.equal(report.verdict.level, 'medium')
})

test('an established listed stablecoin is not flagged for issuer powers and exchange-held supply', () => {
  // Like USDT or USDC on Solana: issuer can mint and freeze, exchanges hold most of the supply.
  const report = buildReport(
    fixture({ mint: 'yes', freeze: 'yes', coinId: 'tether', liquidity: '5000000', top10: '61' }),
    NOW,
  )
  assert.equal(check(report, 'mint').level, 'warn')
  assert.equal(check(report, 'mint').soft, true)
  assert.equal(check(report, 'freeze').soft, true)
  assert.equal(check(report, 'holders').level, 'warn')
  assert.equal(check(report, 'holders').soft, true)
  assert.match(check(report, 'holders').detail, /exchanges/)
  assert.equal(report.verdict.level, 'low')
  assert.equal(report.verdict.headline, 'No major red flags')
  assert.ok(report.verdict.score >= 85)
})

test('pool age: a few weeks is context for an established token, but a new pool still counts', () => {
  const established = { coinId: 'usd-coin', liquidity: '25000000', top10: '42' }
  const weeks = buildReport(fixture({ ...established, created: '2026-11-25T00:00:00Z' }), NOW)
  assert.equal(check(weeks, 'age').title, 'Main pools opened 12 days ago')
  assert.equal(check(weeks, 'age').soft, true)
  assert.equal(weeks.verdict.level, 'low')

  const days = buildReport(fixture({ ...established, created: '2026-12-04T00:00:00Z' }), NOW)
  assert.equal(check(days, 'age').title, 'Very young (3 days old)')
  assert.equal(check(days, 'age').soft, undefined)

  const unlisted = buildReport(fixture({ created: '2026-11-25T00:00:00Z' }), NOW)
  assert.equal(check(unlisted, 'age').title, 'Young (12 days old)')
  assert.equal(check(unlisted, 'age').soft, undefined)
})

test('extreme concentration is still a red flag even on an established listed token', () => {
  const report = buildReport(fixture({ coinId: 'some-coin', liquidity: '5000000', top10: '95' }), NOW)
  assert.equal(check(report, 'holders').level, 'danger')
  assert.equal(report.verdict.level, 'medium')
})

test('a listed token with thin liquidity keeps the strict holder check', () => {
  const report = buildReport(fixture({ coinId: 'small-coin', liquidity: '400000', top10: '70' }), NOW)
  assert.equal(check(report, 'holders').level, 'danger')
  assert.equal(check(report, 'holders').soft, undefined)
})

test('new pool, thin liquidity, concentrated holders and heavy selling are flagged', () => {
  const report = buildReport(
    fixture({ created: '2026-12-06T18:00:00Z', liquidity: '12000', top10: '72', sells: 80, buys: 20 }),
    NOW,
  )
  assert.equal(check(report, 'age').level, 'danger')
  assert.equal(check(report, 'liquidity').level, 'danger')
  assert.equal(check(report, 'holders').level, 'danger')
  assert.equal(check(report, 'sells').level, 'danger')
  assert.equal(report.trades.sellSharePct, 80)
  assert.equal(report.verdict.level, 'high')
  assert.ok(report.verdict.score < 30)
})

test('buys with zero sells looks like a honeypot', () => {
  const report = buildReport(fixture({ sells: 0, buys: 40 }), NOW)
  assert.equal(check(report, 'sells').level, 'danger')
  assert.equal(report.verdict.level, 'high')
})

test('missing optional data becomes "unknown", not a pass', () => {
  const raw = fixture()
  const report = buildReport({ ...raw, info: null, holders: null, trades: null }, NOW)
  assert.equal(check(report, 'mint').level, 'unknown')
  assert.equal(check(report, 'holders').level, 'unknown')
  assert.equal(check(report, 'sells').level, 'unknown')
  assert.ok(report.verdict.score < 100)
})

test('an unknown token gets an explicit not-found verdict', () => {
  const report = buildReport({ address: ADDRESS, token: null }, NOW)
  assert.equal(report.found, false)
  assert.equal(report.verdict.level, 'unknown')
  assert.deepEqual(report.checks, [])
})

test('address validation', () => {
  assert.ok(isSolanaAddress(ADDRESS))
  assert.ok(isSolanaAddress('So11111111111111111111111111111111111111112'))
  assert.ok(isSolanaAddress('11111111111111111111111111111111'))
  assert.ok(!isSolanaAddress('0x0d4a11d5EEaaC28EC3F61d100daF4d40471f1852'))
  assert.ok(!isSolanaAddress('hello'))
  assert.ok(!isSolanaAddress(ADDRESS.slice(0, 40) + 'O0Il'))
})

function appWith(raw, extra = {}) {
  const calls = []
  const coingecko = {
    token: async () => {
      calls.push('token')
      if (!raw.token) throw new UpstreamError(404, 'nf')
      return raw.token
    },
    tokenInfo: async () => raw.info,
    tokenPools: async () => raw.pools,
    topHolders: async () => {
      throw new UpstreamError(401, 'plan')
    },
    tokenOhlcv: async () => null,
    poolOhlcv: async () => null,
    poolTrades: async (pool, token) => {
      calls.push(`trades:${pool}:${token}`)
      return raw.trades
    },
  }
  const jupiter = {
    order: async (args) => ({ transaction: 'AQ==', requestId: 'r1', args }),
    execute: async () => ({ status: 'Success', signature: 'sig' }),
  }
  return { handle: createApp({ coingecko, jupiter, ...extra }), calls }
}

test('scan endpoint: report, plan-gated endpoint degrades, result is cached', async () => {
  const { handle, calls } = appWith(fixture())
  const res = await handle(new Request(`http://x/v1/scan/${ADDRESS}`))
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.symbol, 'WOJAK')
  assert.deepEqual(body.missing, [{ source: 'top_holders', status: 401 }])
  assert.ok(calls.includes(`trades:POOL:${ADDRESS}`))
  await handle(new Request(`http://x/v1/scan/${ADDRESS}`))
  assert.equal(calls.filter((c) => c === 'token').length, 1)
})

test('scan endpoint: bad address 400, unknown token 200 not-found, rate limit 429', async () => {
  const { handle } = appWith({ token: null }, { rateLimitPerMinute: 2 })
  assert.equal((await handle(new Request('http://x/v1/scan/nope'))).status, 400)
  const res = await handle(new Request(`http://x/v1/scan/${ADDRESS}`))
  assert.equal((await res.json()).found, false)
  assert.equal((await handle(new Request(`http://x/v1/scan/${ADDRESS}`))).status, 429)
})

test('order and execute validation', async () => {
  const { handle } = appWith(fixture())
  const taker = 'So11111111111111111111111111111111111111112'
  assert.equal((await handle(new Request(`http://x/v1/order?mint=${ADDRESS}&taker=${taker}&lamports=0`))).status, 400)
  assert.equal((await handle(new Request(`http://x/v1/order?mint=${ADDRESS}&taker=bad&lamports=10`))).status, 400)
  const ok = await handle(
    new Request(`http://x/v1/order?mint=${ADDRESS}&taker=${taker}&lamports=10000000&slippageBps=100`),
  )
  assert.equal(ok.status, 200)
  assert.equal((await ok.json()).args.slippageBps, 100)
  assert.equal((await handle(new Request('http://x/v1/execute', { method: 'POST', body: '{}' }))).status, 400)
  const ex = await handle(
    new Request('http://x/v1/execute', {
      method: 'POST',
      body: JSON.stringify({ signedTransaction: 'AQ==', requestId: 'r1' }),
    }),
  )
  assert.equal((await ex.json()).status, 'Success')
})

// ---- chart, whale moves and wallet X-ray ----
import { normalizeChart, normalizeWhales } from '../src/risk.mjs'

test('chart: candles are sorted oldest first and summarised', () => {
  const chart = normalizeChart({
    data: {
      attributes: {
        ohlcv_list: [
          [3600 * 3, 0, 0, 0, 1.5, 9],
          [3600 * 2, 0, 0, 0, 2, 9],
          [3600, 0, 0, 0, 1, 9],
        ],
      },
    },
  })
  assert.deepEqual(
    chart.points.map((p) => p.price),
    [1, 2, 1.5],
  )
  assert.equal(chart.points[0].t, 3600_000)
  assert.equal(chart.high, 2)
  assert.equal(chart.low, 1)
  assert.equal(chart.changePct, 50)
  assert.equal(normalizeChart(null), null)
  assert.equal(normalizeChart({ data: { attributes: { ohlcv_list: [[1, 0, 0, 0, 1, 0]] } } }), null)
})

test('whales: largest trades first and the dominant seller is identified', () => {
  const t = (kind, usd, wallet) => ({
    attributes: {
      kind,
      volume_in_usd: String(usd),
      tx_from_address: wallet,
      tx_hash: `h${usd}`,
      block_timestamp: '2026-12-06T20:00:00Z',
    },
  })
  const whales = normalizeWhales(
    [t('buy', 50, 'A'), t('sell', 900, 'B'), t('sell', 100, 'C'), t('sell', 600, 'B'), t('buy', 2000, 'D')],
    3,
  )
  assert.deepEqual(
    whales.largest.map((w) => w.usd),
    [2000, 900, 600],
  )
  assert.equal(whales.largest[0].kind, 'buy')
  assert.equal(whales.topSeller.wallet, 'B')
  assert.equal(whales.topSeller.sharePct, (1500 / 1600) * 100)
  assert.equal(normalizeWhales([]), null)
})

test('scan: token chart is used, and the pool chart is the fallback', async () => {
  const candles = {
    data: {
      attributes: {
        ohlcv_list: [
          [7200, 0, 0, 0, 2, 1],
          [3600, 0, 0, 0, 1, 1],
        ],
      },
    },
  }
  const make = (extra) => {
    const raw = fixture()
    const calls = []
    const coingecko = {
      token: async () => raw.token,
      tokenInfo: async () => raw.info,
      tokenPools: async () => raw.pools,
      topHolders: async () => raw.holders,
      poolTrades: async () => raw.trades,
      tokenOhlcv: async () => {
        calls.push('token')
        return candles
      },
      poolOhlcv: async () => {
        calls.push('pool')
        return candles
      },
      ...extra,
    }
    return { handle: createApp({ coingecko, jupiter: {} }), calls }
  }
  const a = make({})
  const reportA = await (await a.handle(new Request(`http://x/v1/scan/${ADDRESS}`))).json()
  assert.equal(reportA.chart.points.length, 2)
  assert.deepEqual(a.calls, ['token'])
  assert.equal(reportA.whales.largest.length, 6)

  const b = make({
    tokenOhlcv: async () => {
      throw new UpstreamError(401, 'plan')
    },
  })
  const reportB = await (await b.handle(new Request(`http://x/v1/scan/${ADDRESS}`))).json()
  assert.equal(reportB.chart.changePct, 100)
  assert.deepEqual(reportB.missing, [])

  const c = make({
    tokenOhlcv: async () => {
      throw new UpstreamError(401, 'plan')
    },
    poolOhlcv: async () => {
      throw new UpstreamError(500, 'x')
    },
  })
  const reportC = await (await c.handle(new Request(`http://x/v1/scan/${ADDRESS}`))).json()
  assert.equal(reportC.chart, null)
  assert.deepEqual(reportC.missing, [{ source: 'chart', status: 500 }])
})

test('xray: values every holding, scans the valuable ones and totals value at risk', async () => {
  const RISKY = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
  const DUST = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
  const UNLISTED = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
  const SOL = 'So11111111111111111111111111111111111111112'
  const safe = fixture()
  const risky = fixture({ mint: 'yes', liquidity: '3000' })
  const scanned = []
  const multiCalls = []
  const coingecko = {
    tokensMulti: async (addresses) => {
      multiCalls.push(addresses)
      const row = (address, symbol, price) => ({
        attributes: { address, symbol, name: symbol, price_usd: String(price), total_reserve_in_usd: '1000' },
      })
      return {
        data: [row(ADDRESS, 'WOJAK', 2), row(RISKY, 'RISK', 10), row(DUST, 'DUST', 0.001), row(SOL, 'SOL', 100)],
      }
    },
    token: async (address) => {
      scanned.push(address)
      return address === RISKY ? risky.token : safe.token
    },
    tokenInfo: async (address) => (address === RISKY ? risky.info : safe.info),
    tokenPools: async (address) => (address === RISKY ? risky.pools : safe.pools),
    topHolders: async () => safe.holders,
    poolTrades: async () => safe.trades,
    tokenOhlcv: async () => null,
    poolOhlcv: async () => null,
  }
  const handle = createApp({ coingecko, jupiter: {} })
  const post = (body) => handle(new Request('http://x/v1/xray', { method: 'POST', body: JSON.stringify(body) }))

  const res = await post({
    holdings: [
      { mint: ADDRESS, amount: 50 },
      { mint: RISKY, amount: 5 },
      { mint: DUST, amount: 10 },
      { mint: UNLISTED, amount: 7 },
    ],
    solAmount: 1.5,
  })
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(multiCalls.length, 1)
  assert.equal(multiCalls[0].length, 5)
  assert.deepEqual(
    body.tokens.map((t) => t.symbol),
    ['SOL', 'WOJAK', 'RISK', 'DUST', null],
  )
  assert.deepEqual(scanned.sort(), [ADDRESS, RISKY].sort())
  const bySymbol = Object.fromEntries(body.tokens.map((t) => [t.symbol, t]))
  assert.equal(bySymbol.SOL.valueUsd, 150)
  assert.equal(bySymbol.SOL.verdict, null)
  assert.equal(bySymbol.WOJAK.verdict.level, 'low')
  assert.equal(bySymbol.RISK.verdict.level, 'high')
  assert.match(bySymbol.RISK.topIssue, /print more tokens|liquidity/i)
  assert.equal(bySymbol.DUST.verdict, null)
  assert.equal(body.highRiskUsd, 50)
  assert.equal(body.lowRiskUsd, 250)
  assert.equal(body.totalValueUsd, 300.01)
  assert.equal(body.scannedCount, 2)
  assert.equal(body.unlistedCount, 1)

  assert.equal((await post({ holdings: [{ mint: 'bad', amount: 1 }] })).status, 400)
  assert.equal((await post({ holdings: [{ mint: ADDRESS, amount: -1 }] })).status, 400)
  assert.equal((await post({ holdings: [] })).status, 400)
  assert.equal((await post({ holdings: 'x' })).status, 400)
})
