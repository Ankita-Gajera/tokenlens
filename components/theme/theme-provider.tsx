import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { AccessibilityInfo, type ViewStyle } from 'react-native'
import { darkColors, lightColors, type ThemeColors } from '@/constants/theme'

export type ThemeMode = 'light' | 'dark'
const KEY = 'tokenlens:theme:v1'

interface ThemeValue {
  c: ThemeColors
  mode: ThemeMode
  isDark: boolean
  setMode: (mode: ThemeMode) => void
  reduceMotion: boolean
}

const ThemeContext = createContext<ThemeValue>({
  c: lightColors,
  mode: 'light',
  isDark: false,
  setMode: () => {},
  reduceMotion: false,
})

/** Light by default; the choice made in Settings is remembered on the device. */
export function ThemeModeProvider({ children }: PropsWithChildren) {
  const [mode, setModeState] = useState<ThemeMode>('light')
  const [reduceMotion, setReduceMotion] = useState(false)

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((saved) => {
        if (saved === 'dark' || saved === 'light') setModeState(saved)
      })
      .catch(() => {})
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => {})
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion)
    return () => sub.remove()
  }, [])

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next)
    AsyncStorage.setItem(KEY, next).catch(() => {})
  }, [])

  const value = useMemo<ThemeValue>(
    () => ({ c: mode === 'dark' ? darkColors : lightColors, mode, isDark: mode === 'dark', setMode, reduceMotion }),
    [mode, setMode, reduceMotion],
  )
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)

/** Builds a component's styles from the active theme and caches them until the theme changes. */
export function useStyles<T>(make: (c: ThemeColors) => T): T {
  const { c } = useTheme()
  return useMemo(() => make(c), [c, make])
}

/** The floating white (or dark) surface used for every card, sheet and bar. */
export const cardSurface = (c: ThemeColors): ViewStyle => ({
  backgroundColor: c.card,
  borderColor: c.line,
  borderCurve: 'continuous',
  borderWidth: c.cardBorderWidth,
  boxShadow: c.shadowCard,
})
