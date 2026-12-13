import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import { onAlertTapped, prepareAlerts } from '@/lib/alerts'
import { isSolanaAddress } from '@/lib/parse-scan'
import { loadWatchlist, onWatchlistChange, refreshWatchlist } from '@/lib/watch-storage'
import { syncWatchTask } from '@/lib/watch-task'
import type { WatchedToken } from '@/lib/watchlist'
import { WATCHLIST_KEY } from './use-watchlist'

/** While the app is open, tokens are re-checked when it comes to the front, at most this often. */
const FOREGROUND_MIN_AGE_MS = 5 * 60_000
let openedTap: string | null = null

/**
 * Invisible glue between the watchlist and the system: keeps the screens in step with background
 * checks, re-checks when the app is opened, and opens the right report when an alert is tapped.
 */
export function WatchBridge() {
  const client = useQueryClient()

  useEffect(() => {
    void prepareAlerts()
    const stop = onWatchlistChange((list) => client.setQueryData<WatchedToken[]>(WATCHLIST_KEY, list))
    const refresh = () => void refreshWatchlist({ minAgeMs: FOREGROUND_MIN_AGE_MS }).catch(() => {})
    // Make sure the background check matches what is stored, for example after a phone restart.
    void loadWatchlist()
      .then((list) => syncWatchTask(list.length > 0))
      .catch(() => {})
    refresh()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh()
    })
    return () => {
      stop()
      subscription.remove()
    }
  }, [client])

  useEffect(
    () =>
      onAlertTapped(({ id, address }) => {
        if (openedTap === id || !isSolanaAddress(address)) return
        openedTap = id
        router.push({ pathname: '/(tabs)/scan/[address]', params: { address } })
      }),
    [],
  )

  return null
}
