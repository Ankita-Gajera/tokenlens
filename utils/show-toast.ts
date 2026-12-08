import { Alert, Platform, ToastAndroid } from 'react-native'

/** Show a short message at the bottom of the screen using Android's built-in toast (no extra native library). */
export function showToast(text: string, length: 'short' | 'long' = 'short') {
  if (Platform.OS === 'android') {
    ToastAndroid.show(text, length === 'long' ? ToastAndroid.LONG : ToastAndroid.SHORT)
    return
  }
  Alert.alert(text)
}
