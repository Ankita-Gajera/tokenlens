import { Linking, StyleSheet } from 'react-native'
import { AppText } from '@/components/app-text'

// Wording and link targets follow https://brand.coingecko.com/resources/attribution-guide
const GECKOTERMINAL = 'https://www.geckoterminal.com/?utm_source=tokenlens&utm_medium=referral'
const COINGECKO_API = 'https://www.coingecko.com/en/api/?utm_source=tokenlens&utm_medium=referral'

const open = (url: string) => void Linking.openURL(url).catch(() => {})

export function CoingeckoAttribution() {
  return (
    <AppText style={styles.text}>
      On-chain data provided by{' '}
      <AppText accessibilityRole="link" style={[styles.text, styles.link]} onPress={() => open(GECKOTERMINAL)}>
        GeckoTerminal
      </AppText>
      {'  ·  '}
      <AppText accessibilityRole="link" style={[styles.text, styles.link]} onPress={() => open(COINGECKO_API)}>
        Powered by Coingecko API
      </AppText>
    </AppText>
  )
}

const styles = StyleSheet.create({
  text: { fontSize: 12, lineHeight: 18, opacity: 0.75, textAlign: 'center' },
  link: { opacity: 1, textDecorationLine: 'underline' },
})
