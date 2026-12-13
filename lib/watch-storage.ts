/**
 * Stores the watchlist on the phone and re-checks it. Used by the screens and by the background
 * task, so it must not depend on React.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { sendAlert } from './alerts'
import { api } from './api'
import { applyCheck, type WatchAlert, type WatchedToken } from './watchlist'

const KEY = 'tokenlens:watchlist:v1'
const listeners = new Set<(list: WatchedToken[]) => void>()

export async function loadWatchlist(): Promise<WatchedToken[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed)
      ? parsed.filter((item) => item && typeof item.address === 'string' && item.baseline)
      : []
  } catch {
    return []
  }
}

export async function saveWatchlist(list: WatchedToken[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(list))
  for (const listener of listeners) listener(list)
}

/** Be told whenever the stored list changes, including from the background task. */
export function onWatchlistChange(listener: (list: WatchedToken[]) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

let running: Promise<WatchAlert[]> | null = null

/**
 * Fetch a fresh report for every watched token that has not been checked for `minAgeMs`,
 * notify about the ones that got riskier, and save. Resolves to the alerts raised.
 * A token whose report cannot be loaded is simply left for the next round.
 */
export function refreshWatchlist({ minAgeMs = 0, now = () => Date.now() } = {}): Promise<WatchAlert[]> {
  if (running) return running
  running = (async () => {
    const alerts: WatchAlert[] = []
    const updated = new Map<string, WatchedToken>()
    for (const item of await loadWatchlist()) {
      if (now() - item.checkedAt < minAgeMs) continue
      try {
        const report = await api.scan(item.address)
        if (!report.found) continue
        const result = applyCheck(item, report, now())
        updated.set(item.address, result.item)
        if (result.alert) {
          alerts.push(result.alert)
          await sendAlert({ ...result.alert, address: item.address })
        }
      } catch {
        // Offline or the server is busy: try again on the next round.
      }
    }
    if (updated.size > 0) {
      // Read the list again so a token added or removed while this ran is not lost or brought back.
      const fresh = await loadWatchlist()
      await saveWatchlist(fresh.map((item) => updated.get(item.address) ?? item))
    }
    return alerts
  })().finally(() => {
    running = null
  })
  return running
}
