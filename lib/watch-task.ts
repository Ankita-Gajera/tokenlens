/**
 * Background re-check of the watchlist. Android runs it roughly every 15 minutes (the shortest
 * interval the system allows) when the phone has a network connection, even with the app closed.
 *
 * The native modules are loaded defensively: if either is missing or fails to start, the watchlist
 * still refreshes whenever the app is opened, and the app itself is never affected.
 * This file is imported by index.js so the task is defined before the system can run it.
 */
import { Platform } from 'react-native'

export const WATCH_TASK = 'tokenlens-watchlist-check'
/** Skip tokens that were checked moments ago, for example because the app was just open. */
const MIN_AGE_MS = 10 * 60_000

type TaskManagerModule = typeof import('expo-task-manager')
type BackgroundTaskModule = typeof import('expo-background-task')

function load<T>(get: () => T): T | null {
  try {
    return get()
  } catch {
    return null
  }
}

const native = Platform.OS === 'android' || Platform.OS === 'ios'
/* eslint-disable @typescript-eslint/no-require-imports */
const TaskManager = native ? load(() => require('expo-task-manager') as TaskManagerModule) : null
const BackgroundTask = native ? load(() => require('expo-background-task') as BackgroundTaskModule) : null

if (TaskManager && BackgroundTask) {
  try {
    TaskManager.defineTask(WATCH_TASK, async () => {
      try {
        // Loaded only when the task runs, so app startup does not depend on it.
        const { refreshWatchlist } = require('./watch-storage') as typeof import('./watch-storage')
        await refreshWatchlist({ minAgeMs: MIN_AGE_MS })
        return BackgroundTask.BackgroundTaskResult.Success
      } catch {
        return BackgroundTask.BackgroundTaskResult.Failed
      }
    })
  } catch {
    // Background checks stay off; alerts still appear when the app is opened.
  }
}
/* eslint-enable @typescript-eslint/no-require-imports */

/** Run the background check only while there is something to watch. */
export async function syncWatchTask(active: boolean): Promise<void> {
  if (!TaskManager || !BackgroundTask) return
  try {
    if (active) await BackgroundTask.registerTaskAsync(WATCH_TASK, { minimumInterval: 15 })
    else await BackgroundTask.unregisterTaskAsync(WATCH_TASK)
  } catch {
    // Background work can be restricted by the system; alerts then appear when the app is opened.
  }
}
