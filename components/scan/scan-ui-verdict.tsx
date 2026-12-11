import { StyleSheet, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { cardSurface, useTheme } from '@/components/theme/theme-provider'
import { Gauge } from '@/components/ui/gauge'
import { verdictTone } from '@/constants/risk'
import type { ScanReport } from '@/lib/api'

/** The answer first: the score gauge, the verdict as a headline, then one plain sentence. */
export function ScanUiVerdict({ verdict }: { verdict: ScanReport['verdict'] }) {
  const { c } = useTheme()
  const tone = verdictTone(c, verdict.level)
  return (
    <View style={[cardSurface(c), styles.card]} accessibilityRole="summary">
      <Gauge score={verdict.score} color={tone.solid} />
      <AppText style={[styles.headline, { color: tone.fg }]}>{verdict.headline}</AppText>
      <AppText style={styles.summary}>{verdict.summary}</AppText>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: 28, paddingBottom: 22, paddingHorizontal: 22, paddingTop: 24 },
  headline: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 30,
    marginTop: 10,
    textAlign: 'center',
  },
  summary: { fontSize: 15, lineHeight: 22, marginTop: 6, textAlign: 'center' },
})
