import test from 'node:test'
import assert from 'node:assert/strict'
import { createSolana, parseHoldings } from '../src/solana.mjs'
import { createApp } from '../src/app.mjs'
import { UpstreamError } from '../src/coingecko.mjs'

const WALLET = 'EXJHiMkj6NRFDfhWBMKccHNwdSpCT7tdvQeRf8yyHm6T'
const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const account = (mint, uiAmount, decimals) => ({
  account: { data: { parsed: { info: { mint, tokenAmount: { uiAmount, decimals } } } } },
})

function rpc(handlers) {
  const calls = []
  const fetchImpl = async (url, init) => {
    const { method, params } = JSON.parse(init.body)
    calls.push(`${url} ${method}`)
    const result = handlers[url]?.(method, params)
    if (result === undefined)
      return new Response(JSON.stringify({ error: { code: 403, message: 'Access forbidden' } }), { status: 403 })
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result }), { status: 200 })
  }
  return { fetchImpl, calls }
}
const good = (method, params) =>
  method === 'getBalance'
    ? { value: 2_500_000_000 }
    : params[1].programId.startsWith('Tokenkeg')
      ? { value: [account(JUP, 10, 6), account(JUP, 5, 6), account(BONK, 0, 5), account('NFT', 1, 0)] }
      : { value: [account(BONK, 1000, 5)] }

test('parseHoldings merges accounts per mint and skips empty accounts and NFTs', () => {
  assert.deepEqual(
    parseHoldings([[account(JUP, 10, 6), account(JUP, 5, 6), account('NFT', 1, 0), account(BONK, 0, 5)], undefined]),
    [{ mint: JUP, amount: 15 }],
  )
})

test('readHoldings falls back to the next endpoint when the first refuses', async () => {
  const { fetchImpl, calls } = rpc({ 'https://public': good })
  const solana = createSolana({ urls: [undefined, 'https://private', 'https://public', 'https://public'], fetchImpl })
  const wallet = await solana.readHoldings(WALLET)
  assert.equal(wallet.solAmount, 2.5)
  assert.deepEqual(wallet.holdings, [
    { mint: JUP, amount: 15 },
    { mint: BONK, amount: 1000 },
  ])
  assert.ok(calls.some((c) => c.startsWith('https://private')))
  assert.equal(calls.filter((c) => c.startsWith('https://public')).length, 3)
})

test('readHoldings throws when every endpoint refuses', async () => {
  const { fetchImpl } = rpc({})
  await assert.rejects(
    createSolana({ urls: ['https://a', 'https://b'], fetchImpl }).readHoldings(WALLET),
    (e) => e instanceof UpstreamError,
  )
})

const coingecko = (extra = {}) => ({
  tokensMulti: async () => ({
    data: [{ attributes: { address: JUP, symbol: 'JUP', price_usd: '0.2', total_reserve_in_usd: '1' } }],
  }),
  token: async () => {
    throw new UpstreamError(404, 'nf')
  },
  ...extra,
})

test('GET /v1/xray/:address reads the wallet on the server', async () => {
  const solana = { readHoldings: async () => ({ solAmount: 0, holdings: [{ mint: JUP, amount: 4 }] }) }
  const handle = createApp({ coingecko: coingecko(), jupiter: {}, solana, xrayMinValueUsd: 1000 })
  const body = await (await handle(new Request(`http://x/v1/xray/${WALLET}`))).json()
  assert.equal(body.empty, false)
  assert.equal(body.report.totalValueUsd, 0.8)
  assert.equal((await handle(new Request('http://x/v1/xray/nope'))).status, 400)

  const empty = createApp({
    coingecko: coingecko(),
    jupiter: {},
    solana: { readHoldings: async () => ({ solAmount: 0, holdings: [] }) },
  })
  assert.deepEqual(await (await empty(new Request(`http://x/v1/xray/${WALLET}`))).json(), { empty: true })
})

test('GET /v1/xray/:address tells the app to read the wallet itself when RPC is unavailable', async () => {
  const failing = {
    readHoldings: async () => {
      throw new UpstreamError(403, 'forbidden')
    },
  }
  for (const solana of [failing, null]) {
    const res = await createApp({ coingecko: coingecko(), jupiter: {}, solana })(
      new Request(`http://x/v1/xray/${WALLET}`),
    )
    assert.equal(res.status, 502)
    assert.equal((await res.json()).code, 'rpc_unavailable')
  }
})

test('xray prices tokens one by one when the batch endpoint is unavailable', async () => {
  const single = []
  const cg = coingecko({
    tokensMulti: async () => {
      throw new UpstreamError(401, 'plan')
    },
    token: async (mint) => {
      single.push(mint)
      return { data: { attributes: { address: mint, symbol: 'JUP', price_usd: '0.5' } } }
    },
  })
  const handle = createApp({ coingecko: cg, jupiter: {}, xrayMinValueUsd: 1000 })
  const res = await handle(
    new Request('http://x/v1/xray', {
      method: 'POST',
      body: JSON.stringify({ holdings: [{ mint: JUP, amount: 10 }] }),
    }),
  )
  const body = await res.json()
  assert.equal(body.totalValueUsd, 5)
  assert.deepEqual(single, [JUP])
})
