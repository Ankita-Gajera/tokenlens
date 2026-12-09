import test from 'node:test'
import assert from 'node:assert/strict'
import { buildAssetLinks } from '../src/assetlinks.mjs'
import { createApp } from '../src/app.mjs'

const FP = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0')).join(':')

test('assetlinks: built from a valid fingerprint, otherwise disabled', () => {
  const links = buildAssetLinks('com.tokenlens.app', ` ${FP.toLowerCase()} , not-a-fingerprint`)
  assert.equal(links[0].target.package_name, 'com.tokenlens.app')
  assert.deepEqual(links[0].target.sha256_cert_fingerprints, [FP.toUpperCase()])
  assert.ok(links[0].relation.includes('delegate_permission/common.handle_all_urls'))
  assert.equal(buildAssetLinks('com.tokenlens.app', undefined), null)
  assert.equal(buildAssetLinks('com.tokenlens.app', 'AB:CD'), null)
})

test('assetlinks: served at the well-known path only when configured', async () => {
  const assetLinks = buildAssetLinks('com.tokenlens.app', FP)
  const res = await createApp({ coingecko: {}, jupiter: {}, assetLinks })(
    new Request('https://x/.well-known/assetlinks.json'),
  )
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type'), /application\/json/)
  assert.deepEqual(await res.json(), assetLinks)
  assert.equal(
    (await createApp({ coingecko: {}, jupiter: {} })(new Request('https://x/.well-known/assetlinks.json'))).status,
    404,
  )
})
