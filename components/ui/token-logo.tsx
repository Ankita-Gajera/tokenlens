import { Image } from 'expo-image'
import { useState } from 'react'
import { View } from 'react-native'
import { AppText } from '@/components/app-text'
import { useTheme } from '@/components/theme/theme-provider'

/** Coingecko sends "missing.png" (not a URL) for tokens without a logo. */
const usable = (uri: string | null | undefined) => typeof uri === 'string' && /^https?:\/\//.test(uri)

/**
 * A token's own logo, always a circle of the same size. When the token has no logo, or the
 * image fails to load, a neutral circle with the symbol's first letter takes its place.
 */
export function TokenLogo({
  uri,
  symbol,
  size = 42,
}: {
  uri: string | null | undefined
  symbol: string | null | undefined
  size?: number
}) {
  const { c } = useTheme()
  // Remember which address failed, so a new address gets a fresh attempt.
  const [failedUri, setFailedUri] = useState<string | null>(null)
  const failed = failedUri !== null && failedUri === uri

  const box = { borderRadius: size / 2, height: size, width: size }
  if (usable(uri) && !failed) {
    return (
      <Image
        accessibilityIgnoresInvertColors
        cachePolicy="memory-disk"
        contentFit="cover"
        onError={() => setFailedUri(uri ?? null)}
        recyclingKey={uri}
        source={{ uri: uri! }}
        style={[box, { backgroundColor: c.fill }]}
        transition={150}
      />
    )
  }
  return (
    <View style={[box, { alignItems: 'center', backgroundColor: c.fill, justifyContent: 'center' }]}>
      <AppText style={{ color: c.mut, fontSize: size * 0.36, fontWeight: '800', lineHeight: size * 0.5 }}>
        {(symbol?.trim() || '?').slice(0, 1).toUpperCase()}
      </AppText>
    </View>
  )
}
