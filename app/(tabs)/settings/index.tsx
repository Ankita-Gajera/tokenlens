import { Linking, Pressable, StyleSheet, View } from 'react-native'
import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import Constants from 'expo-constants'
import { AppText } from '@/components/app-text'
import { SeekerCard } from '@/components/seeker/seeker-card'
import { SettingsUiAccount } from '@/components/settings/settings-ui-account'
import { SettingsUiAlerts } from '@/components/settings/settings-ui-alerts'
import { SettingsUiAppearance, SettingsUiCluster } from '@/components/settings/settings-ui-cluster'
import { cardSurface, useTheme } from '@/components/theme/theme-provider'
import { Rise } from '@/components/ui/rise'
import { Screen } from '@/components/ui/screen'

// Wording and link targets follow https://brand.coingecko.com/resources/attribution-guide
const LINKS = [
  {
    title: 'Market data',
    sub: 'GeckoTerminal · Powered by Coingecko API',
    url: 'https://www.coingecko.com/en/api/?utm_source=tokenlens&utm_medium=referral',
  },
  { title: 'Swaps', sub: 'Routed by Jupiter', url: 'https://jup.ag' },
]

export default function TabSettingsScreen() {
  const { c } = useTheme()
  return (
    <Screen label="Settings" title="Preferences">
      <Rise>
        <SettingsUiAccount />
      </Rise>
      <Rise delay={60}>
        <SeekerCard />
      </Rise>
      <Rise delay={90}>
        <SettingsUiAlerts />
      </Rise>
      <Rise delay={120}>
        <SettingsUiAppearance />
      </Rise>
      <Rise delay={180}>
        <SettingsUiCluster />
      </Rise>
      <Rise delay={240} style={{ gap: 12 }}>
        <AppText style={styles.title}>About</AppText>
        <View style={[cardSurface(c), styles.list]}>
          {LINKS.map((link) => (
            <Pressable
              key={link.title}
              accessibilityRole="link"
              onPress={() => void Linking.openURL(link.url).catch(() => {})}
              style={({ pressed }) => [styles.row, pressed ? { backgroundColor: c.primarySoft } : null]}
            >
              <View style={{ flex: 1 }}>
                <AppText style={styles.rowTitle}>{link.title}</AppText>
                <AppText style={[styles.rowSub, { color: c.mut }]}>{link.sub}</AppText>
              </View>
              <MaterialIcons name="chevron-right" size={20} color={c.mut} />
            </Pressable>
          ))}
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <AppText style={styles.rowTitle}>Version</AppText>
              <AppText style={[styles.rowSub, { color: c.mut }]}>{Constants.expoConfig?.version ?? '1.0.0'}</AppText>
            </View>
          </View>
        </View>
      </Rise>
    </Screen>
  )
}

const styles = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2, lineHeight: 24 },
  list: { borderRadius: 24, overflow: 'hidden', paddingVertical: 6 },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    minHeight: 58,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  rowTitle: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
  rowSub: { fontSize: 13, lineHeight: 18 },
})
