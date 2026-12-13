import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { requestAlerts } from '@/lib/alerts'
import type { ScanReport } from '@/lib/api'
import { loadWatchlist, saveWatchlist } from '@/lib/watch-storage'
import { syncWatchTask } from '@/lib/watch-task'
import { addWatch, isWatched, markSeen, MAX_WATCHED, removeWatch, type WatchedToken } from '@/lib/watchlist'

export const WATCHLIST_KEY = ['watchlist'] as const

export function useWatchlist() {
  return useQuery({ queryKey: WATCHLIST_KEY, queryFn: loadWatchlist, staleTime: Infinity })
}

export type WatchToggleResult =
  { watching: true; notifications: boolean } | { watching: false; reason: 'removed' | 'full' }

/** Start or stop watching the token of a report. Asks for notification permission on the first watch. */
export function useToggleWatch() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (report: ScanReport): Promise<WatchToggleResult> => {
      const list = await loadWatchlist()
      if (isWatched(list, report.address)) {
        const next = removeWatch(list, report.address)
        await saveWatchlist(next)
        await syncWatchTask(next.length > 0)
        return { watching: false, reason: 'removed' }
      }
      if (list.length >= MAX_WATCHED) return { watching: false, reason: 'full' }
      await saveWatchlist(addWatch(list, report, Date.now()))
      const notifications = await requestAlerts()
      await syncWatchTask(true)
      return { watching: true, notifications }
    },
    onSettled: async () => client.setQueryData<WatchedToken[]>(WATCHLIST_KEY, await loadWatchlist()),
  })
}

export function useRemoveWatch() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (address: string) => {
      const next = removeWatch(await loadWatchlist(), address)
      await saveWatchlist(next)
      await syncWatchTask(next.length > 0)
      return next
    },
    onSuccess: (next) => client.setQueryData<WatchedToken[]>(WATCHLIST_KEY, next),
  })
}

/** Clear the "new alert" mark of a token once its report is on screen. */
export function useMarkWatchSeen() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (address: string) => {
      const list = await loadWatchlist()
      if (!list.some((item) => item.address === address && item.alert)) return list
      const next = markSeen(list, address)
      await saveWatchlist(next)
      return next
    },
    onSuccess: (next) => client.setQueryData<WatchedToken[]>(WATCHLIST_KEY, next),
  })
}
