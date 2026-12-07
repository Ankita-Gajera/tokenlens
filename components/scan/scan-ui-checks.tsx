import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { StyleSheet, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { checkColor, checkIcon } from '@/constants/risk'
import type { CheckLevel, RiskCheck } from '@/lib/api'
import { ScanUiCard } from './scan-ui-card'

const ORDER: Record<CheckLevel, number> = { danger: 0, warn: 1, unknown: 2, ok: 3 }

export function ScanUiChecks({ checks }: { checks: RiskCheck[] }) {
  const sorted = [...checks].sort((a, b) => ORDER[a.level] - ORDER[b.level])
  return (
    <ScanUiCard title="What we checked">
      {sorted.map((check) => (
        <View key={check.id} style={styles.row}>
          <MaterialIcons
            name={checkIcon[check.level]}
            size={22}
            color={checkColor(check.level)}
            style={{ marginTop: 1 }}
          />
          <View style={{ flex: 1 }}>
            <AppText style={styles.title}>{check.title}</AppText>
            <AppText style={styles.detail}>{check.detail}</AppText>
          </View>
        </View>
      ))}
    </ScanUiCard>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, paddingVertical: 4 },
  title: { fontSize: 15, fontWeight: '600', lineHeight: 21 },
  detail: { fontSize: 13.5, lineHeight: 19, opacity: 0.75 },
})
