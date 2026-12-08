import test from 'node:test'
import assert from 'node:assert/strict'
import { createJupiter, SOL_MINT } from '../src/jupiter.mjs'
import { createApp } from '../src/app.mjs'

const MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const TAKER = '11111111111111111111111111111111'

function fakeFetch(responses) {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init })
    const next = responses.shift()
    return new Response(JSON.stringify(next.body ?? {}), { status: next.status, headers: next.headers ?? {} })
  }
  return { fetchImpl, calls }
}

const ORDER_OK = {
  status: 200,
  body: {
    transaction: 'AQ==',
    requestId: 'req-1',
    inAmount: '10000000',
    outAmount: '47000000',
    slippageBps: 50,
    priceImpact: -0.12,
    router: 'metis',
    routePlan: [{ swapInfo: { label: 'Meteora DLMM' } }],
  },
}

test('order: retries after a 429 and sends the expected query', async () => {
  const { fetchImpl, calls } = fakeFetch([{ status: 429, body: { error: 'rate limited' } }, ORDER_OK])
  const sleeps = []
  const jupiter = createJupiter({ fetchImpl, sleep: async (ms) => sleeps.push(ms) })
  const order = await jupiter.order({ outputMint: MINT, amountLamports: 10_000_000, taker: TAKER })

  assert.equal(calls.length, 2)
  assert.deepEqual(sleeps, [1100])
  const url = new URL(calls[1].url)
  assert.equal(url.pathname, '/swap/v2/order')
  assert.equal(url.searchParams.get('inputMint'), SOL_MINT)
  assert.equal(url.searchParams.get('outputMint'), MINT)
  assert.equal(url.searchParams.get('taker'), TAKER)
  assert.equal(url.searchParams.get('maxSupportedTransactionVersion'), '0')
  assert.equal(order.requestId, 'req-1')
  assert.equal(order.priceImpactPct, -0.12)
  assert.deepEqual(order.routeLabels, ['Meteora DLMM'])
})

test('order: honours retry-after and gives up after two retries', async () => {
  const limited = { status: 429, body: { error: 'rate limited' }, headers: { 'retry-after': '2' } }
  const { fetchImpl, calls } = fakeFetch([limited, limited, limited])
  const sleeps = []
  const jupiter = createJupiter({ fetchImpl, sleep: async (ms) => sleeps.push(ms) })
  await assert.rejects(
    jupiter.order({ outputMint: MINT, amountLamports: 1000, taker: TAKER }),
    (error) => error.status === 429,
  )
  assert.equal(calls.length, 3)
  assert.deepEqual(sleeps, [2000, 2000])
})

test('order: other errors are not retried', async () => {
  const { fetchImpl, calls } = fakeFetch([{ status: 400, body: { error: 'bad mint' } }])
  const jupiter = createJupiter({ fetchImpl, sleep: async () => {} })
  await assert.rejects(jupiter.order({ outputMint: MINT, amountLamports: 1000, taker: TAKER }), /bad mint/)
  assert.equal(calls.length, 1)
})

test('execute: retries a 429 and posts the signed transaction', async () => {
  const { fetchImpl, calls } = fakeFetch([
    { status: 429 },
    { status: 200, body: { status: 'Success', signature: 'sig-1', outputAmountResult: '47000000' } },
  ])
  const jupiter = createJupiter({ fetchImpl, sleep: async () => {} })
  const result = await jupiter.execute({ signedTransaction: 'AQ==', requestId: 'req-1' })
  assert.equal(calls.length, 2)
  assert.equal(calls[1].init.method, 'POST')
  assert.deepEqual(JSON.parse(calls[1].init.body), { signedTransaction: 'AQ==', requestId: 'req-1' })
  assert.equal(result.signature, 'sig-1')
  assert.equal(result.outputAmount, '47000000')
})

test('icon endpoint serves the PNG for the wallet connect screen', async () => {
  const icon = new Uint8Array([0x89, 0x50, 0x4e, 0x47])
  const handle = createApp({ coingecko: {}, jupiter: {}, icon })
  const res = await handle(new Request('http://x/icon.png'))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'image/png')
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), icon)

  const withoutIcon = createApp({ coingecko: {}, jupiter: {} })
  assert.equal((await withoutIcon(new Request('http://x/icon.png'))).status, 404)
})

test('order endpoint: pay with SKR, reject unknown pay tokens and paying with the token being bought', async () => {
  const seen = []
  const jupiter = {
    order: async (args) => {
      seen.push(args)
      return { transaction: 'AQ==', requestId: 'r' }
    },
  }
  const handle = createApp({ coingecko: {}, jupiter })
  const taker = '11111111111111111111111111111111'
  const SKR = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
  assert.equal(
    (await handle(new Request(`http://x/v1/order?mint=${MINT}&taker=${taker}&amount=100000000&pay=SKR`))).status,
    200,
  )
  assert.equal(seen[0].inputMint, SKR)
  assert.equal(seen[0].amountLamports, 100000000)
  // Old app builds send `lamports` and no `pay`: still SOL.
  assert.equal((await handle(new Request(`http://x/v1/order?mint=${MINT}&taker=${taker}&lamports=1000`))).status, 200)
  assert.equal(seen[1].inputMint, SOL_MINT)
  assert.equal(
    (await handle(new Request(`http://x/v1/order?mint=${MINT}&taker=${taker}&amount=10&pay=DOGE`))).status,
    400,
  )
  assert.equal(
    (await handle(new Request(`http://x/v1/order?mint=${SKR}&taker=${taker}&amount=10&pay=SKR`))).status,
    400,
  )
})

test('order: sends the chosen input mint to Jupiter', async () => {
  const { fetchImpl, calls } = fakeFetch([ORDER_OK])
  const jupiter = createJupiter({ fetchImpl, sleep: async () => {} })
  await jupiter.order({
    inputMint: 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3',
    outputMint: MINT,
    amountLamports: 5,
    taker: TAKER,
  })
  assert.equal(new URL(calls[0].url).searchParams.get('inputMint'), 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3')
})
