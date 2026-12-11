import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { StyleSheet, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { useTheme } from '@/components/theme/theme-provider'
import { Rise } from '@/components/ui/rise'
import { checkIcon, checkTone } from '@/constants/risk'
import type { CheckLevel, RiskCheck } from '@/lib/api'
import { ScanUiCard } from './scan-ui-card'

const ORDER: Record<CheckLevel, number> = { danger: 0, warn: 1, unknown: 2, ok: 3 }

export function ScanUiChecks({ checks }: { checks: RiskCheck[] }) {
  const { c } = useTheme()
  const sorted = [...checks].sort((a, b) => ORDER[a.level] - ORDER[b.level])
  const passed = checks.filter((check) => check.level === 'ok').length
  const flags = checks.filter((check) => check.level === 'danger' || check.level === 'warn').length
  return (
    <ScanUiCard
      title="What we checked"
      right={`${passed} passed · ${flags} ${flags === 1 ? 'flag' : 'flags'}`}
      style={{ gap: 14 }}
    >
      {sorted.map((check, index) => {
        const tone = checkTone(c, check.level)
        return (
          <Rise key={check.id} delay={300 + Math.min(index, 8) * 70}>
            <View style={styles.row}>
              <View style={[styles.badge, { backgroundColor: tone.bg }]}>
                <MaterialIcons name={checkIcon[check.level]} size={18} color={tone.fg} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText style={styles.title}>{check.title}</AppText>
                <AppText style={[styles.detail, { color: c.mut }]}>{check.detail}</AppText>
              </View>
            </View>
          </Rise>
        )
      })}
    </ScanUiCard>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  badge: { alignItems: 'center', borderRadius: 12, height: 36, justifyContent: 'center', width: 36 },
  title: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
  detail: { fontSize: 13, lineHeight: 19, marginTop: 1 },
})
