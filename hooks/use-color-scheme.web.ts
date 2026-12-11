import { useTheme } from '@/components/theme/theme-provider'

/** The app's own light or dark choice (set in Settings), not the phone's system setting. */
export function useColorScheme() {
  return useTheme().mode
}
