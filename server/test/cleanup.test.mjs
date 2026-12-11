import test from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.mjs'
import { parseTokenAccounts, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from '../src/solana.mjs'
import { UpstreamError } from '../src/coingecko.mjs'

const OWNER = 'EXJHiMkj6NRFDfhWBMKccHNwdSpCT7tdvQeRf8yyHm6T'
const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const SPAM = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

const entry = (pubkey, mint, amount, decimals, extra = {}) => ({
  pubkey,
  account: {
    lamports: 2039280,
    data: {
      parsed: {
        info: {
          mint,
          state: 'initialized',
          tokenAmount: { amount, decimals, uiAmount: Number(amount) / 10 ** decimals },
          ...extra,
        },
      },
    },
  },
})

test('parseTokenAccounts keeps what burning and closing need, and flags blocked Token-2022 accounts', () => {
  const rows = parseTokenAccounts(
    [
      entry('acc1', JUP, '0', 6),
      entry('acc2', SPAM, '5000', 5, {
        extensions: [{ extension: 'transferFeeAmount', state: { withheldAmount: 7 } }],
      }),
      entry('acc3', SPAM, '1', 0, { state: 'frozen' }),
    ],
    TOKEN_2022_PROGRAM,
  )
  assert.deepEqual(rows[0], {
    pubkey: 'acc1',
    mint: JUP,
    program: TOKEN_2022_PROGRAM,
    amount: '0',
    decimals: 6,
    uiAmount: 0,
    lamports: 2039280,
    frozen: false,
    closeAuthority: null,
    blocked: false,
  })
  assert.equal(rows[1].blocked, true)
  assert.equal(rows[2].frozen, true)
})

function appWith(accounts, tokensMulti) {
  const solana = { tokenAccounts: async () => accounts }
  const coingecko = { tokensMulti }
  return createApp({ coingecko, jupiter: {}, solana })
}
const row = (pubkey, mint, amount, decimals, extra = {}) => ({
  pubkey,
  mint,
  program: TOKEN_PROGRAM,
  amount,
  decimals,
  uiAmount: 0,
  lamports: 2039280,
  frozen: false,
  closeAuthority: null,
  blocked: false,
  ...extra,
})

test('cleanup offers empty accounts and no-market tokens only', async () => {
  const handle = appWith(
    [
      row('empty1', JUP, '0', 6),
      row('real', JUP, '1000000', 6),
      row('spam', SPAM, '999', 5),
      row('nft', 'NFTmint', '1', 0),
      row('frozen', SPAM, '0', 5, { frozen: true }),
      row('blocked', SPAM, '0', 5, { blocked: true }),
      row('foreign', SPAM, '0', 5, { closeAuthority: 'SomeoneElse' }),
    ],
    async () => ({ data: [{ attributes: { address: JUP } }] }),
  )
  const body = await (await handle(new Request(`http://x/v1/cleanup/${OWNER}`))).json()
  assert.deepEqual(
    body.candidates.map((c) => `${c.pubkey}:${c.kind}`),
    ['empty1:empty', 'spam:no_market'],
  )
  assert.equal(body.totalLamports, 2 * 2039280)
  assert.equal(body.pricingUnavailable, false)
  assert.equal('frozen' in body.candidates[0], false)
})

test('cleanup offers only empty accounts when market data is unavailable', async () => {
  const handle = appWith([row('empty1', JUP, '0', 6), row('spam', SPAM, '999', 5)], async () => {
    throw new UpstreamError(401, 'plan')
  })
  const body = await (await handle(new Request(`http://x/v1/cleanup/${OWNER}`))).json()
  assert.deepEqual(
    body.candidates.map((c) => c.pubkey),
    ['empty1'],
  )
  assert.equal(body.pricingUnavailable, true)
})

test('blockhash and tx-status endpoints', async () => {
  const SIG = '5'.repeat(88)
  const solana = {
    latestBlockhash: async () => ({ blockhash: 'abc', lastValidBlockHeight: 10, minContextSlot: 99 }),
    signatureStatuses: async (sigs) => sigs.map((signature) => ({ signature, status: 'confirmed', error: null })),
  }
  const handle = createApp({ coingecko: {}, jupiter: {}, solana })
  assert.deepEqual(await (await handle(new Request('http://x/v1/blockhash'))).json(), {
    blockhash: 'abc',
    lastValidBlockHeight: 10,
    minContextSlot: 99,
  })
  const ok = await (await handle(new Request(`http://x/v1/tx-status?signatures=${SIG}`))).json()
  assert.equal(ok.statuses[0].status, 'confirmed')
  assert.equal((await handle(new Request('http://x/v1/tx-status?signatures=bad'))).status, 400)
  assert.equal((await handle(new Request('http://x/v1/tx-status'))).status, 400)
  assert.equal((await createApp({ coingecko: {}, jupiter: {} })(new Request('http://x/v1/blockhash'))).status, 502)
})

test('tokens endpoint returns logo and price cards, and rejects bad input', async () => {
  const handle = appWith([], async (mints) => ({
    data: mints
      .filter((mint) => mint === JUP)
      .map((mint) => ({
        attributes: {
          address: mint,
          symbol: 'JUP',
          name: 'Jupiter',
          image_url: 'https://img/jup.png',
          price_usd: '0.19',
        },
      })),
  }))
  const ok = await handle(new Request(`http://localhost/v1/tokens?mints=${JUP},${SPAM}`))
  assert.equal(ok.status, 200)
  const body = await ok.json()
  assert.deepEqual(body.tokens[0], {
    mint: JUP,
    symbol: 'JUP',
    name: 'Jupiter',
    imageUrl: 'https://img/jup.png',
    priceUsd: 0.19,
  })
  assert.deepEqual(body.tokens[1], { mint: SPAM, symbol: null, name: null, imageUrl: null, priceUsd: null })
  assert.equal((await handle(new Request('http://localhost/v1/tokens'))).status, 400)
  assert.equal((await handle(new Request('http://localhost/v1/tokens?mints=nope'))).status, 400)
})
