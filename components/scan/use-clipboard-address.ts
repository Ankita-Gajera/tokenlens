import Clipboard from '@react-native-clipboard/clipboard'
import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { AppState } from 'react-native'
import { extractTokenAddress } from '@/lib/parse-scan'

/** Addresses already offered or dismissed in this app session, so the prompt never nags. */
const handled = new Set<string>()

/** Long clipboard text is somebody's notes, not a token someone just copied. */
const MAX_LENGTH = 300

/**
 * Notices a Solana address on the clipboard while this screen is open, including when the user
 * comes back from another app, so a token copied from a chat can be checked in one tap.
 * `ignore` lists addresses that should never be offered (the user's own wallet).
 */
export function useClipboardAddress(ignore: (string | null | undefined)[] = []) {
  const [address, setAddress] = useState<string | null>(null)
  const skip = ignore.filter(Boolean).join(',')

  const check = useCallback(async () => {
    try {
      const text = ((await Clipboard.getString()) ?? '').trim()
      if (!text || text.length > MAX_LENGTH) return
      const found = extractTokenAddress(text)
      if (!found || handled.has(found) || skip.split(',').includes(found)) return
      setAddress(found)
    } catch {
      // Clipboard access can be refused by the system; the Paste button still works.
    }
  }, [skip])

  useFocusEffect(
    useCallback(() => {
      // Android only lets the focused window read the clipboard, and focus arrives a moment after "active".
      let timer = setTimeout(() => void check(), 300)
      const subscription = AppState.addEventListener('change', (state) => {
        if (state !== 'active') return
        clearTimeout(timer)
        timer = setTimeout(() => void check(), 500)
      })
      return () => {
        clearTimeout(timer)
        subscription.remove()
      }
    }, [check]),
  )

  /** Hide the prompt for this address until the app is restarted. */
  const dismiss = useCallback(() => {
    setAddress((current) => {
      if (current) handled.add(current)
      return null
    })
  }, [])

  return { address, dismiss }
}
