import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addWatch,
  removeWatch,
  markSeen,
  isWatched,
  applyCheck,
  detectAlert,
  MAX_WATCHED,
  ALERT_COOLDOWN_MS,
} from '../lib/watchlist.ts'

const T0 = 1_700_000_000_000
const HOUR = 3_600_000
const ok = (id) => ({ id, level: 'ok', title: `${id} fine` })
const danger = (id, title) => ({ id, level: 'danger', title })
const summary = ({
  address = 'A',
  score = 90,
  level = 'low',
  liq = 1_000_000,
  checks = [ok('mint'), ok('exit')],
} = {}) => ({
  address,
  symbol: 'TKN',
  name: 'Token',
  imageUrl: null,
  liquidityUsd: liq,
  verdict: { level, score },
  checks,
})
const watched = (s = summary()) => addWatch([], s, T0)[0]

test('add, remove, duplicates and the size limit', () => {
  let list = addWatch([], summary(), T0)
  assert.equal(list.length, 1)
  assert.equal(isWatched(list, 'A'), true)
  assert.equal(addWatch(list, summary(), T0), list, 'adding twice changes nothing')
  for (let i = 0; i < 20; i++) list = addWatch(list, summary({ address: 'M' + i }), T0 + i)
  assert.equal(list.length, MAX_WATCHED)
  list = removeWatch(list, 'A')
  assert.equal(isWatched(list, 'A'), false)
  assert.equal(list.length, MAX_WATCHED - 1)
})

test('nothing changed: no alert, and small moves stay quiet', () => {
  const item = watched()
  assert.equal(detectAlert(item, summary(), T0 + HOUR), null)
  assert.equal(detectAlert(item, summary({ score: 84, liq: 900_000 }), T0 + HOUR), null)
})

test('losing the ability to sell always alerts, even inside the cooldown', () => {
  const item = { ...watched(), lastAlertAt: T0 }
  const alert = detectAlert(
    item,
    summary({ level: 'high', score: 40, checks: [danger('exit', 'No way to sell right now')] }),
    T0 + 60_000,
  )
  assert.equal(alert.title, '$TKN can no longer be sold')
  assert.equal(alert.note, 'No way to sell right now')
})

test('a new red flag, a worse verdict, a score drop and a liquidity drop each alert', () => {
  const item = watched()
  const flag = detectAlert(
    item,
    summary({ score: 68, level: 'medium', checks: [danger('sells', 'Heavy selling (81% of volume)')] }),
    T0 + HOUR,
  )
  assert.equal(flag.title, '$TKN: new red flag')
  assert.equal(flag.body, 'Heavy selling (81% of volume). Safety score 90 → 68.')
  assert.equal(flag.note, 'Heavy selling (81% of volume)')

  const verdict = detectAlert(item, summary({ score: 84, level: 'medium' }), T0 + HOUR)
  assert.equal(verdict.title, '$TKN is now "Be careful"')
  assert.equal(verdict.body, 'Safety score 90 → 84.')
  assert.equal(verdict.note, 'Now "Be careful" · score 90 → 84')

  const drop = detectAlert(item, summary({ score: 78 }), T0 + HOUR)
  assert.equal(drop.title, '$TKN got riskier')
  assert.equal(drop.note, 'Score 90 → 78')

  const liq = detectAlert(item, summary({ liq: 650_000 }), T0 + HOUR)
  assert.equal(liq.title, '$TKN liquidity fell 35%')
  assert.equal(liq.note, 'Liquidity fell 35% to $650.0K')
  assert.equal(liq.body, '$1.00M → $650.0K. Thin liquidity makes it harder to sell.')
})

test('a red flag that was already there when watching started is not news', () => {
  const start = summary({ score: 60, level: 'medium', checks: [danger('holders', 'Top 10 wallets hold 80%')] })
  const item = watched(start)
  assert.equal(detectAlert(item, start, T0 + HOUR), null)
})

test('after an alert the same state stays quiet, and the cooldown holds back flapping', () => {
  let item = watched()
  const bad = summary({ score: 68, level: 'medium', checks: [danger('sells', 'Heavy selling (81% of volume)')] })
  let result = applyCheck(item, bad, T0 + HOUR)
  assert.ok(result.alert)
  item = result.item
  assert.equal(item.alert.title, '$TKN: new red flag')
  assert.equal(item.lastAlertAt, T0 + HOUR)

  result = applyCheck(item, bad, T0 + 2 * HOUR)
  assert.equal(result.alert, null, 'same state again')
  item = result.item
  assert.ok(item.alert, 'the unseen alert is kept until the report is opened')

  // The flag clears, then comes back an hour later: still inside the cooldown.
  item = applyCheck(item, summary({ score: 88 }), T0 + 3 * HOUR).item
  result = applyCheck(item, bad, T0 + 4 * HOUR)
  assert.equal(result.alert, null)

  // Once the cooldown has passed it is reported again.
  result = applyCheck(result.item, summary({ score: 88 }), T0 + 5 * HOUR)
  result = applyCheck(result.item, bad, T0 + HOUR + ALERT_COOLDOWN_MS + HOUR)
  assert.ok(result.alert)
})

test('a slow slide adds up: the baseline keeps the best state seen', () => {
  let item = watched(summary({ score: 90 }))
  for (const [i, score] of [86, 83].entries()) {
    const result = applyCheck(item, summary({ score }), T0 + (i + 1) * HOUR)
    assert.equal(result.alert, null)
    item = result.item
  }
  assert.equal(item.baseline.score, 90)
  const result = applyCheck(item, summary({ score: 79 }), T0 + 5 * HOUR)
  assert.equal(result.alert.title, '$TKN got riskier')
  assert.equal(result.alert.body, 'Safety score 90 → 79.')
  assert.equal(result.item.baseline.score, 79)

  // An improvement raises the bar quietly.
  item = applyCheck(watched(summary({ score: 70, level: 'medium' })), summary({ score: 95 }), T0 + HOUR).item
  assert.equal(item.baseline.score, 95)
  assert.equal(item.baseline.level, 'low')
})

test('missing numbers never cause an alert or a crash', () => {
  const item = watched(summary({ score: null, liq: null, level: 'unknown' }))
  assert.equal(detectAlert(item, summary({ score: null, liq: null, level: 'unknown' }), T0 + HOUR), null)
  assert.equal(detectAlert(item, summary({ score: 50, liq: 10, level: 'medium' }), T0 + HOUR), null)
  const result = applyCheck(item, summary({ score: 50, liq: 10, level: 'medium' }), T0 + HOUR)
  assert.equal(result.item.baseline.score, 50)
  const zero = watched(summary({ liq: 0 }))
  assert.equal(detectAlert(zero, summary({ liq: 0 }), T0 + HOUR), null)
})

test('opening the report clears the alert badge', () => {
  let list = addWatch([], summary(), T0)
  list = [applyCheck(list[0], summary({ score: 70 }), T0 + HOUR).item]
  assert.ok(list[0].alert)
  list = markSeen(list, 'A')
  assert.equal(list[0].alert, null)
  assert.equal(markSeen(list, 'A')[0].alert, null)
})
