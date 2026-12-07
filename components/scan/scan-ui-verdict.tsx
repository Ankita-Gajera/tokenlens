import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { StyleSheet, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { verdictColor } from '@/constants/risk'
import type { ScanReport } from '@/lib/api'

const ICON = { low: 'verified-user', medium: 'warning', high: 'dangerous', unknown: 'help' } as const

export function ScanUiVerdict({ verdict }: { verdict: ScanReport['verdict'] }) {
  const color = verdictColor(verdict.level)
  return (
    <View style={[styles.box, { backgroundColor: color }]} accessibilityRole="summary">
      <View style={styles.row}>
        <MaterialIcons name={ICON[verdict.level]} size={34} color="white" />
        <View style={{ flex: 1 }}>
          <AppText style={styles.headline}>{verdict.headline}</AppText>
          {verdict.score !== null ? <AppText style={styles.score}>Safety score {verdict.score}/100</AppText> : null}
        </View>
      </View>
      <AppText style={styles.summary}>{verdict.summary}</AppText>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { borderRadius: 20, gap: 12, padding: 18 },
  row: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  headline: { color: 'white', fontSize: 24, fontWeight: '800', lineHeight: 28 },
  score: { color: 'white', fontSize: 14, opacity: 0.9 },
  summary: { color: 'white', fontSize: 15, lineHeight: 21 },
})
