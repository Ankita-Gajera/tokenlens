/**
 * Local notifications for watchlist alerts. Everything is created on the phone itself:
 * no push service, no account, and nothing leaves the device.
 */
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'

export const ALERT_CHANNEL = 'risk-alerts'
const supported = Platform.OS === 'android' || Platform.OS === 'ios'
let prepared = false

/** Set up the Android channel and let alerts show while the app is open. Safe to call often. */
export async function prepareAlerts(): Promise<void> {
  if (!supported || prepared) return
  prepared = true
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    })
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(ALERT_CHANNEL, {
        name: 'Risk alerts',
        description: 'When a token on your watchlist gets riskier.',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#6C47FF',
      })
    }
  } catch {
    prepared = false
  }
}

export async function alertsAllowed(): Promise<boolean> {
  if (!supported) return false
  try {
    return (await Notifications.getPermissionsAsync()).granted
  } catch {
    return false
  }
}

/** Ask for permission to notify (Android 13 and later show a system prompt the first time). */
export async function requestAlerts(): Promise<boolean> {
  if (!supported) return false
  try {
    await prepareAlerts()
    const current = await Notifications.getPermissionsAsync()
    if (current.granted) return true
    if (!current.canAskAgain) return false
    return (await Notifications.requestPermissionsAsync()).granted
  } catch {
    return false
  }
}

/** Show a notification now. Resolves to false when notifications are off or unavailable. */
export async function sendAlert(alert: { title: string; body: string; address?: string }): Promise<boolean> {
  if (!supported) return false
  try {
    await prepareAlerts()
    if (!(await alertsAllowed())) return false
    await Notifications.scheduleNotificationAsync({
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
