import { PropsWithChildren, useMemo } from 'react'
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router'
import { ThemeModeProvider, useTheme } from '@/components/theme/theme-provider'

function NavigationTheme({ children }: PropsWithChildren) {
  const { c, isDark } = useTheme()
  const theme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme
    return {
      ...base,
      dark: isDark,
      colors: {
        ...base.colors,
        primary: c.primary,
        background: c.bg,
        card: c.bg,
        text: c.ink,
        border: c.line,
        notification: c.bad,
      },
    }
  }, [c, isDark])
  return <ThemeProvider value={theme}>{children}</ThemeProvider>
}

export function useAppTheme() {
  const { isDark } = useTheme()
  return { colorScheme: isDark ? ('dark' as const) : ('light' as const), isDark }
}

export function AppTheme({ children }: PropsWithChildren) {
  return (
    <ThemeModeProvider>
      <NavigationTheme>{children}</NavigationTheme>
    </ThemeModeProvider>
  )
}
