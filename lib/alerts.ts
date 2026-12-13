/**
 * Local notifications for watchlist alerts. Everything is created on the phone itself:
 * no push service, no account, and nothing leaves the device.
 *
 * expo-notifications is loaded on first use, inside a try, so a problem with it can only switch
 * alerts off and never stop the app from starting.
 */
import type { NotificationResponse } from 'expo-notifications'
import { Platform } from 'react-native'

export const ALERT_CHANNEL = 'risk-alerts'
type NotificationsModule = typeof import('expo-notifications')

let cached: NotificationsModule | null | undefined
function notifications(): NotificationsModule | null {
  if (cached !== undefined) return cached
  cached = null
  if (Platform.OS === 'android' || Platform.OS === 'ios') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      cached = require('expo-notifications') as NotificationsModule
    } catch {
      cached = null
    }
  }
  return cached
}

let prepared = false

/** Set up the Android channel and let alerts show while the app is open. Safe to call often. */
export async function prepareAlerts(): Promise<void> {
  const N = notifications()
  if (!N || prepared) return
  prepared = true
  try {
    N.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    })
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync(ALERT_CHANNEL, {
        name: 'Risk alerts',
        description: 'When a token on your watchlist gets riskier.',
        importance: N.AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#6C47FF',
      })
    }
  } catch {
    prepared = false
  }
}

export async function alertsAllowed(): Promise<boolean> {
  const N = notifications()
  if (!N) return false
  try {
    return (await N.getPermissionsAsync()).granted
  } catch {
    return false
  }
}

/** Ask for permission to notify (Android 13 and later show a system prompt the first time). */
export async function requestAlerts(): Promise<boolean> {
  const N = notifications()
  if (!N) return false
  try {
    await prepareAlerts()
    const current = await N.getPermissionsAsync()
    if (current.granted) return true
    if (!current.canAskAgain) return false
    return (await N.requestPermissionsAsync()).granted
  } catch {
    return false
  }
}

/** Show a notification now. Resolves to false when notifications are off or unavailable. */
export async function sendAlert(alert: { title: string; body: string; address?: string }): Promise<boolean> {
  const N = notifications()
  if (!N) return false
  try {
    await prepareAlerts()
    if (!(await alertsAllowed())) return false
    await N.scheduleNotificationAsync({
      content: {
        title: alert.title,
        body: alert.body,
        data: alert.address ? { address: alert.address } : {},
        color: '#6C47FF',
      },
      trigger: Platform.OS === 'android' ? { channelId: ALERT_CHANNEL } : null,
    })
    return true
  } catch {
    return false
  }
}

/** The token address carried by a tapped alert, if any. */
function addressOf(response: NotificationResponse | null | undefined): { id: string; address: string } | null {
  const address = response?.notification.request.content.data?.address
  if (!response || typeof address !== 'string') return null
  return { id: response.notification.request.identifier, address }
}

/**
 * Call `open` with the alert that started the app, if any, and with every alert tapped afterwards.
 * Returns a function that stops listening.
 */
export function onAlertTapped(open: (tap: { id: string; address: string }) => void): () => void {
  const N = notifications()
  if (!N) return () => {}
  try {
    const first = addressOf(N.getLastNotificationResponse())
    if (first) open(first)
    const subscription = N.addNotificationResponseReceivedListener((response) => {
      const tap = addressOf(response)
      if (tap) open(tap)
    })
    return () => subscription.remove()
  } catch {
    return () => {}
  }
}
