import test from 'node:test'
import assert from 'node:assert/strict'
import { rememberScan, compareScans, formatGap, COMPARE_AFTER_MS, MAX_RECENT } from '../lib/scan-history.ts'

const rep = (address, score, level = 'low', liq = 1000, price = 1) => ({
  address,
  symbol: 'T',
  name: 'Token',
  imageUrl: null,
  liquidityUsd: liq,
  priceUsd: price,
  verdict: { level, score },
})
const T0 = 1_000_000_000

test('first scan has nothing to compare with', () => {
  const list = rememberScan([], rep('A', 90), T0)
  assert.equal(list.length, 1)
  assert.equal(list[0].prev, null)
  assert.equal(compareScans(list[0], list[0].prev), null)
})

test('a refresh inside the window keeps the older comparison point', () => {
  let list = rememberScan([], rep('A', 90, 'low', 1000), T0)
  list = rememberScan(list, rep('A', 88), T0 + 60_000) // refresh after 1 min: not a new check
  assert.equal(list[0].prev, null)
  list = rememberScan(list, rep('A', 70, 'medium', 600), T0 + 60_000 + COMPARE_AFTER_MS) // real re-check
  assert.equal(list[0].prev.score, 88)
  assert.equal(list[0].prev.at, T0 + 60_000)
  list = rememberScan(list, rep('A', 69, 'medium', 590), T0 + 90_000 + COMPARE_AFTER_MS) // refresh again
  assert.equal(list[0].prev.score, 88, 'refresh must not replace the comparison point')
  assert.equal(list.length, 1)
})

test('compare: riskier, safer and unchanged', () => {
  const prev = { level: 'low', score: 90, liquidityUsd: 1000, priceUsd: 2, at: T0 }
  const worse = compareScans({ level: 'medium', score: 70, liquidityUsd: 600, priceUsd: 1, at: T0 + 1 }, prev)
  assert.equal(worse.tone, 'worse')
  assert.deepEqual(worse.score, { from: 90, to: 70, delta: -20 })
  assert.equal(Math.round(worse.liquidityPct), -40)
  assert.equal(worse.pricePct, -50)
  assert.deepEqual(worse.levelChanged, { from: 'low', to: 'medium' })
  assert.equal(compareScans({ level: 'low', score: 90, liquidityUsd: 700, priceUsd: 2, at: 1 }, prev).tone, 'worse') // -30% liquidity alone
  assert.equal(compareScans({ level: 'low', score: 100, liquidityUsd: 1000, priceUsd: 2, at: 1 }, prev).tone, 'better')
  const same = compareScans({ level: 'low', score: 88, liquidityUsd: 1050, priceUsd: 2.1, at: 1 }, prev)
  assert.equal(same.tone, 'same')
  assert.equal(same.levelChanged, null)
})

test('compare: entries saved by the old app version (no liquidity or price) still work', () => {
  const old = { level: 'high', score: 40, at: T0 }
  const change = compareScans({ level: 'medium', score: 60, liquidityUsd: 500, priceUsd: 1, at: 1 }, old)
  assert.equal(change.liquidityPct, null)
  assert.equal(change.liquidity, null)
  assert.equal(change.pricePct, null)
  assert.equal(change.tone, 'better')
  const unknown = compareScans(
    { level: 'low', score: null, liquidityUsd: null, priceUsd: null, at: 1 },
    { level: 'low', score: null, liquidityUsd: 0, priceUsd: 0, at: 0 },
  )
  assert.equal(unknown.score, null)
  assert.equal(unknown.liquidityPct, null)
  assert.equal(unknown.tone, 'same')
  // an old-format list entry upgrades cleanly
  const list = rememberScan(
    [{ address: 'A', symbol: 'T', name: 'n', level: 'low', score: 80, at: T0 }],
    rep('A', 60, 'medium'),
    T0 + COMPARE_AFTER_MS,
  )
  assert.deepEqual(list[0].prev, { level: 'low', score: 80, liquidityUsd: null, priceUsd: null, at: T0 })
})

test('list keeps order, de-duplicates and is capped', () => {
  let list = []
  for (let i = 0; i < 20; i++) list = rememberScan(list, rep('M' + i, 50), T0 + i)
  assert.equal(list.length, MAX_RECENT)
  assert.equal(list[0].address, 'M19')
  list = rememberScan(list, rep('M10', 50), T0 + 100)
  assert.equal(list[0].address, 'M10')
  assert.equal(list.filter((x) => x.address === 'M10').length, 1)
})

test('formatGap', () => {
  assert.equal(formatGap(20_000), '1 minute')
  assert.equal(formatGap(12 * 60_000), '12 minutes')
  assert.equal(formatGap(3 * 3_600_000), '3 hours')
  assert.equal(formatGap(60 * 60_000), '1 hour')
  assert.equal(formatGap(5 * 86_400_000), '5 days')
})

test('headline names what the tone is based on', () => {
  const prev = { level: 'low', score: 92, liquidityUsd: 4_600_000, priceUsd: 1, at: T0 }
  assert.equal(
    compareScans({ level: 'low', score: 97, liquidityUsd: 3_160_000, priceUsd: 1, at: 1 }, prev).headline,
    'Liquidity has dropped since your last check',
  )
  assert.equal(
    compareScans({ level: 'high', score: 97, liquidityUsd: 9_000_000, priceUsd: 1, at: 1 }, prev).headline,
    'Riskier than when you last checked',
  )
  assert.equal(
    compareScans({ level: 'low', score: 92, liquidityUsd: 6_000_000, priceUsd: 1, at: 1 }, prev).headline,
    'Liquidity has grown since your last check',
  )
  assert.equal(
    compareScans({ level: 'low', score: 93, liquidityUsd: 4_700_000, priceUsd: 1, at: 1 }, prev).headline,
    'Little has changed since your last check',
  )
  assert.equal(
    compareScans(
      { level: 'low', score: 100, liquidityUsd: 4_600_000, priceUsd: 1, at: 1 },
      { ...prev, level: 'medium', score: 70 },
    ).headline,
    'Looks healthier than last time',
  )
})
