import { useMemo } from 'react'
import { useTheme } from '@/components/theme/theme-provider'
import { Font } from '@/constants/theme'

/** Shared look for every stack header: flat, on the canvas colour, with a bold centred title. */
export function useHeaderOptions() {
  const { c } = useTheme()
  return useMemo(
    () => ({
      headerShadowVisible: false,
      headerStyle: { backgroundColor: c.bg },
      headerTintColor: c.ink,
      headerTitleAlign: 'center' as const,
      headerTitleStyle: { color: c.ink, fontFamily: Font[800], fontSize: 17 },
    }),
    [c],
  )
}
