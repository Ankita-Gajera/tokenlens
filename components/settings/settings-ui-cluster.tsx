import { StyleSheet, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { useTheme, type ThemeMode } from '@/components/theme/theme-provider'
import { Segmented } from '@/components/ui/segmented'
import { useCluster } from '../cluster/cluster-provider'

const THEMES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const

/** Light or dark. The choice is remembered on this phone. */
export function SettingsUiAppearance() {
  const { mode, setMode } = useTheme()
  return (
    <View style={styles.section}>
      <AppText style={styles.title}>Appearance</AppText>
      <Segmented<ThemeMode> options={THEMES} value={mode} onChange={setMode} />
    </View>
  )
}

export function SettingsUiCluster() {
  const { c } = useTheme()
  const { selectedCluster, clusters, setSelectedCluster } = useCluster()
  return (
    <View style={styles.section}>
      <AppText style={styles.title}>Network</AppText>
      <Segmented
        options={clusters.map((cluster) => ({ value: cluster.id as string, label: cluster.name }))}
        value={selectedCluster.id as string}
        onChange={(id) => {
          const next = clusters.find((cluster) => cluster.id === id)
          if (next) setSelectedCluster(next)
        }}
      />
      <AppText style={[styles.note, { color: c.mut }]}>
        Token data and swaps use Solana mainnet. Devnet is available for testing the wallet flow.
      </AppText>
    </View>
  )
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  title: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2, lineHeight: 24 },
  note: { fontSize: 13, lineHeight: 19 },
})
