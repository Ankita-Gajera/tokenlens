import { Linking, StyleSheet } from 'react-native'
import { AppText } from '@/components/app-text'
import { useTheme } from '@/components/theme/theme-provider'

// Wording and link targets follow https://brand.coingecko.com/resources/attribution-guide
const GECKOTERMINAL = 'https://www.geckoterminal.com/?utm_source=tokenlens&utm_medium=referral'
const COINGECKO_API = 'https://www.coingecko.com/en/api/?utm_source=tokenlens&utm_medium=referral'

const open = (url: string) => void Linking.openURL(url).catch(() => {})

export function CoingeckoAttribution() {
  const { c } = useTheme()
  return (
    <AppText style={[styles.text, { color: c.mut }]}>
      On-chain data provided by{' '}
      <AppText
        accessibilityRole="link"
        style={[styles.text, styles.link, { color: c.mut }]}
        onPress={() => open(GECKOTERMINAL)}
      >
        GeckoTerminal
      </AppText>
      {'  ·  '}
      <AppText
        accessibilityRole="link"
        style={[styles.text, styles.link, { color: c.mut }]}
        onPress={() => open(COINGECKO_API)}
      >
        Powered by Coingecko API
      </AppText>
    </AppText>
  )
}

const styles = StyleSheet.create({
  text: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
  link: { textDecorationLine: 'underline' },
})
