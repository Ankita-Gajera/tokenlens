/**
 * Background re-check of the watchlist. Android runs it roughly every 15 minutes (the shortest
 * interval the system allows) when the phone has a network connection, even with the app closed.
 * This file must be imported when the app starts so the task is defined before the system runs it.
 */
import * as BackgroundTask from 'expo-background-task'
import * as TaskManager from 'expo-task-manager'
import { Platform } from 'react-native'
import { refreshWatchlist } from './watch-storage'

export const WATCH_TASK = 'tokenlens-watchlist-check'
const supported = Platform.OS === 'android' || Platform.OS === 'ios'
/** Skip tokens that were checked moments ago, for example because the app was just open. */
const MIN_AGE_MS = 10 * 60_000

if (supported) {
  try {
    TaskManager.defineTask(WATCH_TASK, async () => {
      try {
        await refreshWatchlist({ minAgeMs: MIN_AGE_MS })
        return BackgroundTask.BackgroundTaskResult.Success
      } catch {
        return BackgroundTask.BackgroundTaskResult.Failed
      }
    })
  } catch {
    // Without the native module the watchlist still refreshes whenever the app is opened.
  }
}

/** Run the background check only while there is something to watch. */
export async function syncWatchTask(active: boolean): Promise<void> {
  if (!supported) return
  try {
    if (active) await BackgroundTask.registerTaskAsync(WATCH_TASK, { minimumInterval: 15 })
    else await BackgroundTask.unregisterTaskAsync(WATCH_TASK)
  } catch {
    // Background work can be restricted by the system; alerts then appear when the app is opened.
  }
}
