import test from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.mjs'
import { UpstreamError } from '../src/coingecko.mjs'
import { probeRoundTrip, PROBE_LAMPORTS } from '../src/exit-check.mjs'
import { createJupiter, SOL_MINT } from '../src/jupiter.mjs'
import { buildReport } from '../src/risk.mjs'
import { parseMint, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from '../src/solana.mjs'

const MINT = '8J69rbLTzWWgUJziFY8jeu5tDwEPBwUz4pKBMr5rpump'
const NOW = Date.parse('2026-12-07T00:00:00Z')

function fakeFetch(responses) {
  const calls = []
  const queue = [...responses]
  const fetchImpl = async (url) => {
    calls.push(String(url))
    const next = queue.shift()
    return {
      ok: next.status >= 200 && next.status < 300,
      status: next.status,
      headers: { get: () => null },
      json: async () => next.body,
    }
  }
  return { fetchImpl, calls }
}

/** A Jupiter stand-in: `back` is the share of the SOL that comes back when selling. */
function fakeJupiter({ buy = 'ok', sell = 'ok', back = 0.99 } = {}) {
  const calls = []
  return {
    calls,
    quote: async ({ inputMint, amount }) => {
      calls.push(inputMint === SOL_MINT ? 'buy' : 'sell')
      const mode = inputMint === SOL_MINT ? buy : sell
      if (mode === 'none') return { ok: false, noRoute: true }
      if (mode === 'error') throw new UpstreamError(429, 'rate limited')
      if (mode === 'hang') return new Promise(() => {})
      return inputMint === SOL_MINT
        ? { ok: true, outAmount: '5000000' }
        : { ok: true, outAmount: String(Math.round(PROBE_LAMPORTS * back)), amount }
    },
  }
}

// ---------- Jupiter quote ----------

test('quote: prices a swap without a taker and retries once after a 429', async () => {
  const { fetchImpl, calls } = fakeFetch([
    { status: 429, body: { error: 'rate limited' } },
    { status: 200, body: { outAmount: '28116815', transaction: null } },
  ])
  const jupiter = createJupiter({ fetchImpl, sleep: async () => {} })
  const quote = await jupiter.quote({ inputMint: SOL_MINT, outputMint: MINT, amount: 100_000_000 })
  assert.deepEqual(quote, { ok: true, outAmount: '28116815' })
  assert.equal(calls.length, 2)
  const url = new URL(calls[1])
  assert.equal(url.searchParams.get('taker'), null)
  assert.equal(url.searchParams.get('amount'), '100000000')
})

test('quote: "Failed to get quotes" means no route; an outage or rate limit throws instead', async () => {
  const none = createJupiter({
    fetchImpl: fakeFetch([{ status: 400, body: { error: 'Failed to get quotes' } }]).fetchImpl,
  })
  assert.deepEqual(await none.quote({ inputMint: MINT, outputMint: SOL_MINT, amount: 5 }), { ok: false, noRoute: true })

  const zero = createJupiter({ fetchImpl: fakeFetch([{ status: 200, body: { outAmount: '0' } }]).fetchImpl })
  assert.deepEqual(await zero.quote({ inputMint: MINT, outputMint: SOL_MINT, amount: 5 }), { ok: false, noRoute: true })

  const down = createJupiter({ fetchImpl: fakeFetch([{ status: 503, body: null }]).fetchImpl })
  await assert.rejects(down.quote({ inputMint: MINT, outputMint: SOL_MINT, amount: 5 }), (e) => e.status === 503)

  const invalid = createJupiter({
    fetchImpl: fakeFetch([{ status: 400, body: { error: 'amount is required' } }]).fetchImpl,
  })
  await assert.rejects(invalid.quote({ inputMint: MINT, outputMint: SOL_MINT, amount: 5 }), (e) => e.status === 400)

  const limited = { status: 429, body: { error: 'rate limited' } }
  const busy = createJupiter({ fetchImpl: fakeFetch([limited, limited]).fetchImpl, sleep: async () => {} })
  await assert.rejects(busy.quote({ inputMint: MINT, outputMint: SOL_MINT, amount: 5 }), (e) => e.status === 429)
})

// ---------- round-trip probe ----------

test('probe: reports what comes back from selling exactly what the buy returned', async () => {
  const jupiter = fakeJupiter({ back: 0.93 })
  const result = await probeRoundTrip(jupiter, MINT)
  assert.equal(result.status, 'ok')
  assert.equal(result.inLamports, PROBE_LAMPORTS)
  assert.equal(result.backLamports, 93_000_000)
  assert.ok(Math.abs(result.lossPct - 7) < 1e-9)
  assert.deepEqual(jupiter.calls, ['buy', 'sell'])
})

test('probe: a buy that prices and a sale that does not is "no sell route"', async () => {
  assert.deepEqual(await probeRoundTrip(fakeJupiter({ sell: 'none' }), MINT), {
    status: 'no_sell_route',
    inLamports: PROBE_LAMPORTS,
  })
  assert.deepEqual(await probeRoundTrip(fakeJupiter({ buy: 'none' }), MINT), { status: 'no_buy_route' })
})

test('probe: one failed sell quote is checked again before the token is called unsellable', async () => {
  let sells = 0
  const jupiter = {
    quote: async ({ inputMint }) => {
      if (inputMint === SOL_MINT) return { ok: true, outAmount: '5000000' }
      sells += 1
      return sells === 1 ? { ok: false, noRoute: true } : { ok: true, outAmount: '99000000' }
    },
  }
  const result = await probeRoundTrip(jupiter, MINT, { confirmDelayMs: 0 })
  assert.equal(result.status, 'ok')
  assert.equal(sells, 2)

  const never = fakeJupiter({ sell: 'none' })
  assert.equal((await probeRoundTrip(never, MINT, { confirmDelayMs: 0 })).status, 'no_sell_route')
  assert.deepEqual(never.calls, ['buy', 'sell', 'sell'])
})

test('probe: says nothing when Jupiter fails, hangs, is missing, or the token is SOL', async () => {
  assert.equal(await probeRoundTrip(fakeJupiter({ buy: 'error' }), MINT), null)
  // A rate-limited sell must never be mistaken for "cannot sell".
  assert.equal(await probeRoundTrip(fakeJupiter({ sell: 'error' }), MINT), null)
  assert.equal(await probeRoundTrip(fakeJupiter({ sell: 'hang' }), MINT, { deadlineMs: 20 }), null)
  assert.equal(await probeRoundTrip({}, MINT), null)
  assert.equal(await probeRoundTrip(null, MINT), null)
  assert.equal(await probeRoundTrip(fakeJupiter(), SOL_MINT), null)
  // A profit from rounding is not a negative loss.
  assert.equal((await probeRoundTrip(fakeJupiter({ back: 1.02 }), MINT)).lossPct, 0)
})

// ---------- on-chain mint rules ----------

const mintAccount = ({ owner = TOKEN_2022_PROGRAM, slot = 432_000 * 700, extensions, info = {} } = {}) => ({
  context: { slot },
  value: {
    owner,
    data: { parsed: { type: 'mint', info: { mintAuthority: null, freezeAuthority: null, ...info, extensions } } },
  },
})
const feeConfig = (newerBps, olderBps, newerEpoch, authority = 'AUTH') => ({
  extension: 'transferFeeConfig',
  state: {
    newerTransferFee: { epoch: newerEpoch, maximumFee: 1, transferFeeBasisPoints: newerBps },
    olderTransferFee: { epoch: 1, maximumFee: 1, transferFeeBasisPoints: olderBps },
    transferFeeConfigAuthority: authority,
  },
})

test('parseMint: picks the transfer fee in force for the current epoch', () => {
  // Read at epoch 700: a fee scheduled from epoch 698 applies, one scheduled from 705 does not yet.
  assert.equal(parseMint(mintAccount({ extensions: [feeConfig(269, 420, 698)] })).transferFeeBps, 269)
  assert.equal(parseMint(mintAccount({ extensions: [feeConfig(269, 420, 705)] })).transferFeeBps, 420)
})

test('parseMint: reads authorities and the extensions that can block or take tokens', () => {
  const parsed = parseMint(
    mintAccount({
      info: { mintAuthority: 'M', freezeAuthority: 'F' },
      extensions: [
        { extension: 'permanentDelegate', state: { delegate: 'D' } },
        { extension: 'transferHook', state: { authority: 'A', programId: 'HOOK' } },
        { extension: 'defaultAccountState', state: { accountState: 'frozen' } },
        { extension: 'nonTransferable' },
      ],
    }),
  )
  assert.deepEqual(parsed, {
    token2022: true,
    mintAuthority: 'M',
    freezeAuthority: 'F',
    transferFeeBps: null,
    transferFeeAuthority: null,
    permanentDelegate: 'D',
    transferHook: 'HOOK',
    nonTransferable: true,
    defaultFrozen: true,
  })
  const unset = parseMint(
    mintAccount({
      extensions: [
        { extension: 'permanentDelegate', state: { delegate: null } },
        { extension: 'transferHook', state: { authority: null, programId: null } },
        { extension: 'defaultAccountState', state: { accountState: 'initialized' } },
      ],
    }),
  )
  assert.equal(unset.permanentDelegate, null)
  assert.equal(unset.transferHook, null)
  assert.equal(unset.defaultFrozen, false)
})

test('parseMint: a classic SPL mint has no extensions; non-mints and missing accounts are null', () => {
  const classic = parseMint(mintAccount({ owner: TOKEN_PROGRAM, extensions: undefined }))
  assert.equal(classic.token2022, false)
  assert.equal(classic.transferFeeBps, null)
  assert.equal(parseMint({ context: { slot: 1 }, value: null }), null)
  assert.equal(parseMint(null), null)
  assert.equal(parseMint(mintAccount({ owner: '11111111111111111111111111111111' })), null)
  const account = mintAccount()
  account.value.data.parsed.type = 'account'
  assert.equal(parseMint(account), null)
  assert.equal(parseMint({ context: { slot: 1 }, value: { owner: TOKEN_PROGRAM, data: ['AA==', 'base64'] } }), null)
})

// ---------- risk checks ----------

function raw(overrides = {}) {
  const o = { coinId: null, liquidity: '900000', holders: 19901, mint: 'no', freeze: 'no', ...overrides }
  const trade = (kind) => ({ attributes: { kind, volume_in_usd: '100', block_timestamp: '2026-12-06T20:00:00Z' } })
  return {
    address: MINT,
    token: {
      data: {
        id: `solana_${MINT}`,
        attributes: {
          address: MINT,
          name: 'Wojak',
          symbol: 'WOJAK',
          coingecko_coin_id: o.coinId,
          price_usd: '0.0021',
          total_reserve_in_usd: o.liquidity,
        },
      },
    },
    info: {
      data: {
        attributes: {
          mint_authority: o.mint,
          freeze_authority: o.freeze,
          is_honeypot: 'no',
          holders: { count: o.holders, distribution_percentage: { top_10: '18.5' } },
          developer_holding_percentage: '1.2',
        },
      },
    },
    pools: {
      data: [
        {
          attributes: { address: 'POOL', pool_created_at: '2025-11-03T20:41:29Z', reserve_in_usd: o.liquidity },
          relationships: { base_token: { data: { id: `solana_${MINT}` } } },
        },
      ],
    },
    trades: { data: [...Array(50).fill(trade('sell')), ...Array(50).fill(trade('buy'))] },
    chain: o.chain ?? null,
    roundTrip: o.roundTrip ?? null,
  }
}
const check = (report, id) => report.checks.find((c) => c.id === id)
const classicChain = {
  token2022: false,
  mintAuthority: null,
  freezeAuthority: null,
  transferFeeBps: null,
  transferFeeAuthority: null,
  permanentDelegate: null,
  transferHook: null,
  nonTransferable: false,
  defaultFrozen: false,
}
const okTrip = (lossPct) => ({
  status: 'ok',
  inLamports: PROBE_LAMPORTS,
  backLamports: Math.round(PROBE_LAMPORTS * (1 - lossPct / 100)),
  lossPct,
})

test('risk: without chain or probe data the report has no extra checks and is unchanged', () => {
  const report = buildReport(raw(), NOW)
  assert.equal(report.verdict.level, 'low')
  assert.equal(report.verdict.score, 100)
  for (const id of ['exit', 'tax', 'delegate', 'frozen', 'hook', 'locked']) assert.equal(check(report, id), undefined)
})

test('risk: a cheap round trip passes and says how much came back', () => {
  const report = buildReport(raw({ roundTrip: okTrip(0.2), chain: classicChain }), NOW)
  assert.equal(check(report, 'exit').level, 'ok')
  assert.equal(check(report, 'exit').title, 'You can sell it (round trip costs 0.2%)')
  assert.match(check(report, 'exit').detail, /0\.1 SOL in, 0\.0998 SOL back/)
  assert.equal(check(report, 'tax').title, 'No transfer tax')
  assert.equal(report.verdict.level, 'low')
  assert.equal(report.verdict.score, 100)
  assert.equal(
    check(buildReport(raw({ roundTrip: okTrip(0.02) }), NOW), 'exit').title,
    'You can sell it (round trip costs under 0.1%)',
  )
})

test('risk: an expensive round trip warns, a ruinous one is a danger', () => {
  const warn = buildReport(raw({ roundTrip: okTrip(14) }), NOW)
  assert.equal(check(warn, 'exit').level, 'warn')
  assert.equal(check(warn, 'exit').title, 'Selling straight back loses 14%')
  assert.equal(warn.verdict.level, 'low')
  const danger = buildReport(raw({ roundTrip: okTrip(42.4) }), NOW)
  assert.equal(check(danger, 'exit').level, 'danger')
  assert.equal(danger.verdict.level, 'medium')
})

test('risk: a token that can be bought but not sold is high risk on that alone', () => {
  const report = buildReport(raw({ roundTrip: { status: 'no_sell_route', inLamports: PROBE_LAMPORTS } }), NOW)
  assert.equal(check(report, 'exit').level, 'danger')
  assert.equal(check(report, 'exit').title, 'No way to sell right now')
  assert.equal(report.verdict.level, 'high')
  assert.equal(report.verdict.headline, 'High risk')
  assert.equal(check(report, 'exit').critical, undefined)
})

test('risk: no route at all is reported as unknown, not as a red flag', () => {
  const report = buildReport(raw({ roundTrip: { status: 'no_buy_route' } }), NOW)
  assert.equal(check(report, 'exit').level, 'unknown')
  assert.equal(report.verdict.level, 'low')
})

test('risk: a built-in transfer tax is flagged by size', () => {
  const tax = (bps) =>
    check(buildReport(raw({ chain: { ...classicChain, token2022: true, transferFeeBps: bps } }), NOW), 'tax')
  assert.equal(tax(269).level, 'warn')
  assert.equal(tax(269).title, '2.7% tax on every transfer')
  assert.equal(tax(1000).level, 'danger')
  assert.equal(tax(1000).title, '10% tax on every transfer')
  const brutal = buildReport(raw({ chain: { ...classicChain, token2022: true, transferFeeBps: 9000 } }), NOW)
  assert.equal(brutal.verdict.level, 'high')
  assert.equal(tax(0).level, 'ok')
  const switchable = { ...classicChain, token2022: true, transferFeeBps: 0, transferFeeAuthority: 'AUTH' }
  assert.equal(check(buildReport(raw({ chain: switchable }), NOW), 'tax').title, 'A transfer tax can be switched on')
})

test('risk: a permanent delegate or frozen-by-default token is critical unless the issuer is established', () => {
  const powers = { ...classicChain, token2022: true, permanentDelegate: 'D', defaultFrozen: true, transferHook: 'H' }
  const unlisted = buildReport(raw({ chain: powers }), NOW)
  assert.equal(check(unlisted, 'delegate').level, 'danger')
  assert.equal(check(unlisted, 'frozen').level, 'danger')
  assert.equal(check(unlisted, 'hook').level, 'warn')
  assert.equal(unlisted.verdict.level, 'high')

  // PayPal USD style: listed, deep liquidity, many holders, issuer keeps compliance powers.
  const stable = buildReport(
    raw({
      coinId: 'paypal-usd',
      liquidity: '25000000',
      holders: 80000,
      chain: { ...powers, mintAuthority: 'M', freezeAuthority: 'F', transferFeeBps: 0, transferFeeAuthority: 'A' },
      roundTrip: okTrip(0.1),
    }),
    NOW,
  )
  for (const id of ['mint', 'freeze', 'tax', 'delegate', 'frozen', 'hook']) {
    assert.equal(check(stable, id).level, 'warn', id)
    assert.equal(check(stable, id).soft, true, id)
  }
  assert.equal(stable.verdict.level, 'low')

  const locked = buildReport(raw({ chain: { ...classicChain, token2022: true, nonTransferable: true } }), NOW)
  assert.equal(check(locked, 'locked').level, 'danger')
  assert.equal(locked.verdict.level, 'high')
})

test('risk: the chain decides who controls the mint when it disagrees with Coingecko', () => {
  const stale = buildReport(raw({ mint: 'no', chain: { ...classicChain, mintAuthority: 'CREATOR' } }), NOW)
  assert.equal(check(stale, 'mint').level, 'danger')
  const cleared = buildReport(raw({ mint: 'yes', freeze: 'yes', chain: classicChain }), NOW)
  assert.equal(check(cleared, 'mint').level, 'ok')
  assert.equal(check(cleared, 'freeze').level, 'ok')
})

// ---------- wiring ----------

function appWith({ jupiter = fakeJupiter(), solana = null, ...extra } = {}) {
  const data = raw()
  const calls = { token: 0 }
  const coingecko = {
    token: async () => {
      calls.token += 1
      return data.token
    },
    tokenInfo: async () => data.info,
    tokenPools: async () => data.pools,
    topHolders: async () => null,
    tokenOhlcv: async () => null,
    poolOhlcv: async () => null,
    poolTrades: async () => data.trades,
    tokensMulti: async () => ({
      data: [{ attributes: { address: MINT, symbol: 'WOJAK', name: 'Wojak', price_usd: '2', image_url: null } }],
    }),
  }
  return { handle: createApp({ coingecko, jupiter, solana, ...extra }), calls, jupiter }
}
const scan = async (handle) => (await handle(new Request(`http://x/v1/scan/${MINT}`))).json()

test('scan: includes the sell probe and the on-chain rules, and caches the probe', async () => {
  let t = NOW
  const solana = { mintInfo: async () => ({ ...classicChain, token2022: true, transferFeeBps: 500 }) }
  const { handle, calls, jupiter } = appWith({ solana, now: () => t })
  const report = await scan(handle)
  assert.equal(check(report, 'exit').level, 'ok')
  assert.equal(check(report, 'tax').title, '5% tax on every transfer')
  assert.deepEqual(jupiter.calls, ['buy', 'sell'])

  await scan(handle)
  assert.equal(calls.token, 1)

  // After the report cache expires the token is read again, but the probe is still fresh.
  t += 60_000
  const again = await scan(handle)
  assert.equal(calls.token, 2)
  assert.equal(check(again, 'exit').level, 'ok')
  assert.deepEqual(jupiter.calls, ['buy', 'sell'])

  t += 11 * 60_000
  await scan(handle)
  assert.deepEqual(jupiter.calls, ['buy', 'sell', 'buy', 'sell'])
})

test('scan: a failing or hanging Jupiter or RPC never breaks or stalls the report', async () => {
  const hanging = { mintInfo: () => new Promise(() => {}) }
  const { handle } = appWith({
    jupiter: fakeJupiter({ sell: 'hang' }),
    solana: hanging,
    exitDeadlineMs: 20,
    chainDeadlineMs: 20,
  })
  const report = await scan(handle)
  assert.equal(report.found, true)
  assert.equal(report.verdict.level, 'low')
  assert.equal(check(report, 'exit'), undefined)
  assert.equal(check(report, 'tax'), undefined)

  const failing = {
    mintInfo: async () => {
      throw new UpstreamError(502, 'rpc down')
    },
  }
  const second = await scan(appWith({ jupiter: fakeJupiter({ buy: 'error' }), solana: failing }).handle)
  assert.equal(second.verdict.score, 100)
  assert.equal(check(second, 'exit'), undefined)

  // A probe that got no answer is not repeated for a minute, then tried again.
  let t = NOW
  const flaky = fakeJupiter({ buy: 'error' })
  const app = appWith({ jupiter: flaky, now: () => t, cacheTtlMs: 1000 })
  await scan(app.handle)
  t += 5000
  await scan(app.handle)
  assert.deepEqual(flaky.calls, ['buy'])
  t += 61_000
  await scan(app.handle)
  assert.deepEqual(flaky.calls, ['buy', 'buy'])

  // Older deployments and tests pass a Jupiter client without quote().
  const legacy = await scan(appWith({ jupiter: { order: async () => ({}) } }).handle)
  assert.equal(check(legacy, 'exit'), undefined)
})

test('xray: never starts a sell probe, and a later full report still gets one', async () => {
  const { handle, jupiter, calls } = appWith()
  const post = await handle(
    new Request('http://x/v1/xray', {
      method: 'POST',
      body: JSON.stringify({ holdings: [{ mint: MINT, amount: 10 }] }),
    }),
  )
  const xray = await post.json()
  assert.equal(xray.tokens[0].verdict.level, 'low')
  assert.deepEqual(jupiter.calls, [])
  assert.equal(calls.token, 1)

  const report = await scan(handle)
  assert.equal(check(report, 'exit').level, 'ok')
  assert.deepEqual(jupiter.calls, ['buy', 'sell'])
  assert.equal(calls.token, 2)

  // The full report is now cached and serves X-ray as well.
  await handle(
    new Request('http://x/v1/xray', {
      method: 'POST',
      body: JSON.stringify({ holdings: [{ mint: MINT, amount: 10 }] }),
    }),
  )
  assert.equal(calls.token, 2)
})

test('scan: a honeypot found by the probe is carried into the verdict', async () => {
  const report = await scan(appWith({ jupiter: fakeJupiter({ sell: 'none' }) }).handle)
  assert.equal(report.verdict.level, 'high')
  assert.match(report.verdict.summary, /no way to sell right now/)
})
