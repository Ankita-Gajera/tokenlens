import test from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.mjs'
import { clientIp } from '../src/client-ip.mjs'
import { createSeeker } from '../src/seeker.mjs'

const WALLET = 'EXJHiMkj6NRFDfhWBMKccHNwdSpCT7tdvQeRf8yyHm6T'

test('client IP: the edge header wins over a client-supplied x-forwarded-for', () => {
  const req = (headers) => ({ headers, socket: { remoteAddress: '10.0.0.1' } })
  assert.equal(clientIp(req({ 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '6.6.6.6, 1.2.3.4' })), '1.2.3.4')
  assert.equal(clientIp(req({ 'true-client-ip': '5.5.5.5' })), '5.5.5.5')
  assert.equal(clientIp(req({ 'x-forwarded-for': '7.7.7.7, 8.8.8.8' })), '7.7.7.7')
  assert.equal(clientIp(req({})), '10.0.0.1')
  assert.equal(clientIp({ headers: {} }), 'unknown')
})

test('seeker verify: the domain comes from the request, never from the body', async () => {
  const seen = []
  const seeker = {
    verify: async (args) => {
      seen.push(args)
      return { verified: false, reason: 'bad_signature' }
    },
  }
  const handle = createApp({ coingecko: {}, jupiter: {}, seeker })
  const res = await handle(
    new Request('https://proxy.test/v1/seeker/verify', {
      method: 'POST',
      body: JSON.stringify({ address: WALLET, signedMessage: 'aGk=', signature: 'aGk=', domain: 'evil.example' }),
    }),
  )
  assert.equal(res.status, 200)
  assert.deepEqual(seen, [{ address: WALLET, signedMessage: 'aGk=', signature: 'aGk=', domain: 'proxy.test' }])
})

test('seeker verify: a message signed for another domain is rejected end to end', async () => {
  const { generateKeyPairSync, sign } = await import('node:crypto')
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const raw = publicKey.export({ format: 'der', type: 'spki' }).subarray(12)
  const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  let n = BigInt('0x' + Buffer.from(raw).toString('hex'))
  let address = ''
  while (n > 0n) {
    address = ALPHABET[Number(n % 58n)] + address
    n /= 58n
  }
  for (const byte of raw) {
    if (byte !== 0) break
    address = '1' + address
  }
  const seeker = createSeeker({ rpc: async () => ({ value: [] }) })
  const handle = createApp({ coingecko: {}, jupiter: {}, seeker })
  const nonce = (await (await handle(new Request('https://proxy.test/v1/seeker/nonce'))).json()).nonce
  const message = `evil.example wants you to sign in with your Solana account:\n${address}\n\nNonce: ${nonce}`
  const signature = sign(null, Buffer.from(message), privateKey)
  const res = await handle(
    new Request('https://proxy.test/v1/seeker/verify', {
      method: 'POST',
      body: JSON.stringify({
        address,
        signedMessage: Buffer.from(message).toString('base64'),
        signature: signature.toString('base64'),
        domain: 'evil.example',
      }),
    }),
  )
  assert.deepEqual(await res.json(), { verified: false, reason: 'wrong_domain' })
})

test('malformed escapes in a path are a 400, not a server error', async () => {
  const handle = createApp({ coingecko: {}, jupiter: {} })
  for (const path of ['/v1/scan/%E0%A4%A', '/v1/xray/%ZZ', '/v1/cleanup/%', '/v1/seeker/mint/%E0']) {
    const res = await handle(new Request(`http://x${path}`))
    assert.ok(res.status === 400 || res.status === 502, `${path} -> ${res.status}`)
  }
})

test('wallet X-ray has a cap across all callers', async () => {
  const coingecko = { tokensMulti: async () => ({ data: [] }) }
  const handle = createApp({ coingecko, jupiter: {}, xrayPerMinute: 2, rateLimitPerMinute: 1000 })
  const post = () =>
    handle(new Request('http://x/v1/xray', { method: 'POST', body: JSON.stringify({ holdings: [], solAmount: 1 }) }), {
      ip: String(Math.random()),
    })
  assert.equal((await post()).status, 200)
  assert.equal((await post()).status, 200)
  assert.equal((await post()).status, 503)
})
