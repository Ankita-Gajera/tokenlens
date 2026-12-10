import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { createSeeker, isSgtMintAccount, parseSiwsMessage, SGT_GROUP, verifySolanaSignature } from '../src/seeker.mjs'
import { createApp } from '../src/app.mjs'
import { TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from '../src/solana.mjs'

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
function base58Encode(bytes) {
  let n = BigInt('0x' + Buffer.from(bytes).toString('hex'))
  let out = ''
  while (n > 0n) {
    out = ALPHABET[Number(n % 58n)] + out
    n /= 58n
  }
  for (const b of bytes) {
    if (b !== 0) break
    out = '1' + out
  }
  return out
}
function wallet() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const raw = Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url')
  return { address: base58Encode(raw), sign: (msg) => sign(null, msg, privateKey) }
}
const siws = (p, address) =>
  `${p.domain} wants you to sign in with your Solana account:\n${address}\n\n${p.statement}\n\nURI: ${p.uri}\nVersion: 1\nNonce: ${p.nonce}\nIssued At: ${p.issuedAt}\nExpiration Time: ${p.expirationTime}`

const sgtMint = {
  owner: TOKEN_2022_PROGRAM,
  data: {
    parsed: {
      info: {
        extensions: [{ extension: 'tokenGroupMember', state: { group: SGT_GROUP, mint: 'm', memberNumber: 7 } }],
      },
    },
  },
}
const otherMint = {
  owner: TOKEN_2022_PROGRAM,
  data: { parsed: { info: { extensions: [{ extension: 'tokenGroupMember', state: { group: 'SomeOtherGroup' } }] } } },
}

test('signature and message helpers', () => {
  const w = wallet()
  const msg = Buffer.from('hello')
  assert.equal(verifySolanaSignature(w.address, msg, w.sign(msg)), true)
  assert.equal(verifySolanaSignature(w.address, Buffer.from('hellO'), w.sign(msg)), false)
  assert.equal(verifySolanaSignature(wallet().address, msg, w.sign(msg)), false)
  const parsed = parseSiwsMessage(
    siws(
      {
        domain: 'a.example',
        statement: 's',
        uri: 'https://a.example',
        nonce: 'abc',
        issuedAt: 'x',
        expirationTime: 'y',
      },
      'ADDR',
    ),
  )
  assert.deepEqual(parsed, { domain: 'a.example', address: 'ADDR', nonce: 'abc', expirationTime: 'y' })
  assert.equal(isSgtMintAccount(sgtMint), true)
  assert.equal(isSgtMintAccount(otherMint), false)
  assert.equal(isSgtMintAccount({ ...sgtMint, owner: TOKEN_PROGRAM }), false)
  assert.equal(isSgtMintAccount(null), false)
})

function setup(holdsSgt) {
  const calls = []
  const rpc = async (method, params) => {
    calls.push(method)
    if (method === 'getTokenAccountsByOwner') {
      return {
        value: [
          { account: { data: { parsed: { info: { mint: 'SGTmint', tokenAmount: { amount: '1', decimals: 0 } } } } } },
          { account: { data: { parsed: { info: { mint: 'Fungible', tokenAmount: { amount: '5', decimals: 6 } } } } } },
        ],
      }
    }
    if (method === 'getMultipleAccounts') return { value: params[0].map(() => (holdsSgt ? sgtMint : otherMint)) }
  }
  let t = 1_000_000
  const seeker = createSeeker({ rpc, now: () => t })
  const handle = createApp({ coingecko: {}, jupiter: {}, seeker })
  return { handle, calls, advance: (ms) => (t += ms) }
}

async function signInFlow(handle, w, tamper = (m) => m) {
  const payload = await (await handle(new Request('https://proxy.test/v1/seeker/nonce'))).json()
  const message = Buffer.from(tamper(siws(payload, w.address)))
  const body = {
    address: w.address,
    signedMessage: message.toString('base64'),
    signature: w.sign(message).toString('base64'),
  }
  return {
    payload,
    body,
    verify: () =>
      handle(new Request('https://proxy.test/v1/seeker/verify', { method: 'POST', body: JSON.stringify(body) })),
  }
}

test('verify: a signed sign-in from an SGT holder is verified once, and the nonce cannot be reused', async () => {
  const { handle, calls } = setup(true)
  const w = wallet()
  const flow = await signInFlow(handle, w)
  assert.equal(flow.payload.domain, 'proxy.test')
  assert.equal(flow.payload.uri, 'https://proxy.test')
  const first = await (await flow.verify()).json()
  assert.deepEqual(first, { verified: true, mint: 'SGTmint' })
  assert.deepEqual(calls, ['getTokenAccountsByOwner', 'getMultipleAccounts'])
  assert.equal((await (await flow.verify()).json()).reason, 'expired_nonce')
})

test('verify: rejects non-holders, forged signatures, wrong domain, wrong address and expired nonces', async () => {
  const w = wallet()
  assert.equal((await (await (await signInFlow(setup(false).handle, w)).verify()).json()).reason, 'no_sgt')

  const forged = await signInFlow(setup(true).handle, w)
  forged.body.signature = wallet().sign(Buffer.from(forged.body.signedMessage, 'base64')).toString('base64')
  assert.equal((await (await forged.verify()).json()).reason, 'bad_signature')

  // A validly signed message for another site is rejected for its domain.
  const wrongDomain = await signInFlow(setup(true).handle, w, (m) => m.replace('proxy.test wants', 'evil.test wants'))
  assert.equal((await (await wrongDomain.verify()).json()).reason, 'wrong_domain')

  const other = wallet()
  const wrongAddress = await signInFlow(setup(true).handle, w)
  wrongAddress.body.address = other.address
  // Claiming someone else's address fails because the signature is not theirs.
  assert.equal((await (await wrongAddress.verify()).json()).reason, 'bad_signature')

  const s = setup(true)
  const late = await signInFlow(s.handle, w)
  s.advance(11 * 60_000)
  assert.equal((await (await late.verify()).json()).reason, 'expired_nonce')

  const made = await signInFlow(setup(true).handle, w, (m) => m.replace(/Nonce: .+/, 'Nonce: madeup'))
  assert.equal((await (await made.verify()).json()).reason, 'expired_nonce')
})

test('verified Seeker holders get a deeper X-ray of their own wallet', async () => {
  const { handle } = setup(true)
  const w = wallet()
  await (await signInFlow(handle, w)).verify()
  // Reuse the same app with a Solana reader and market data to check the scan limit.
  const holdings = Array.from({ length: 30 }, (_, i) => ({ mint: base58Encode(Buffer.alloc(32, i + 1)), amount: 10 }))
  const scanned = []
  const fixtureToken = {
    data: { attributes: { name: 'T', symbol: 'T', price_usd: '5', total_reserve_in_usd: '900000' } },
  }
  const coingecko = {
    tokensMulti: async (mints) => ({
      data: mints.map((address) => ({ attributes: { address, symbol: 'T', price_usd: '5' } })),
    }),
    token: async (m) => {
      scanned.push(m)
      return fixtureToken
    },
    tokenInfo: async () => null,
    tokenPools: async () => null,
    topHolders: async () => null,
    tokenOhlcv: async () => null,
    poolOhlcv: async () => null,
  }
  const seekerRpc = async (method, params) =>
    method === 'getTokenAccountsByOwner'
      ? {
          value: [
            { account: { data: { parsed: { info: { mint: 'SGTmint', tokenAmount: { amount: '1', decimals: 0 } } } } } },
          ],
        }
      : { value: params[0].map(() => sgtMint) }
  const seeker = createSeeker({ rpc: seekerRpc })
  const solana = { readHoldings: async () => ({ solAmount: 0, holdings }) }
  const app = createApp({ coingecko, jupiter: {}, solana, seeker })
  const flow = await signInFlow(app, w)
  await flow.verify()
  const res = await (await app(new Request(`https://proxy.test/v1/xray/${w.address}`))).json()
  assert.equal(res.seekerVerified, true)
  assert.equal(scanned.length, 25)
  assert.equal(res.report.scannedCount, 25)

  scanned.length = 0
  const stranger = wallet()
  const res2 = await (await app(new Request(`https://proxy.test/v1/xray/${stranger.address}`))).json()
  assert.equal(res2.seekerVerified, false)
  // Same tokens, so the reports come from the cache; only the depth of the check differs.
  assert.equal(res2.report.scannedCount, 10)
})

test('seeker routes are unavailable when not configured, and mint check validates input', async () => {
  const handle = createApp({ coingecko: {}, jupiter: {} })
  assert.equal((await handle(new Request('http://x/v1/seeker/nonce'))).status, 502)
  const { handle: h } = setup(true)
  assert.equal((await h(new Request('http://x/v1/seeker/mint/bad'))).status, 400)
  const ok = await (await h(new Request('http://x/v1/seeker/mint/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'))).json()
  assert.equal(ok.isSeekerGenesisToken, true)
  assert.equal((await h(new Request('http://x/v1/seeker/verify', { method: 'POST', body: '{}' }))).status, 400)
})

test('verify: accepts the double-base64 form that the React Native wallet library produces', async () => {
  const { handle } = setup(true)
  const w = wallet()
  const payload = await (await handle(new Request('https://proxy.test/v1/seeker/nonce'))).json()
  const message = Buffer.from(siws(payload, w.address))
  // The wallet returns base64 text; the library turns that text into bytes; the app base64-encodes those bytes.
  const twice = (bytes) => Buffer.from(bytes.toString('base64'), 'utf8').toString('base64')
  const body = { address: w.address, signedMessage: twice(message), signature: twice(w.sign(message)) }
  const res = await handle(
    new Request('https://proxy.test/v1/seeker/verify', { method: 'POST', body: JSON.stringify(body) }),
  )
  assert.deepEqual(await res.json(), { verified: true, mint: 'SGTmint' })

  // A tampered message in the same form is still rejected.
  const p2 = await (await handle(new Request('https://proxy.test/v1/seeker/nonce'))).json()
  const m2 = Buffer.from(siws(p2, w.address))
  const forged = {
    address: w.address,
    signedMessage: twice(Buffer.from(m2.toString().replace('proxy.test', 'evil.test'))),
    signature: twice(w.sign(m2)),
  }
  const res2 = await handle(
    new Request('https://proxy.test/v1/seeker/verify', { method: 'POST', body: JSON.stringify(forged) }),
  )
  assert.equal((await res2.json()).reason, 'bad_signature')
})
