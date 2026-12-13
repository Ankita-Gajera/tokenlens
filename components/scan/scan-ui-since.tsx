import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { StyleSheet, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { cardSurface, useTheme } from '@/components/theme/theme-provider'
import { formatPct, formatUsd } from '@/lib/format'
import { formatGap, type ScanChange } from '@/lib/scan-history'

/** What moved between the previous check of this token and now. */
export function ScanUiSince({ change, now }: { change: ScanChange; now: number }) {
  const { c } = useTheme()
  const tone =
    change.tone === 'worse'
      ? { bg: c.badBg, fg: c.badFg, icon: 'trending-down' as const }
      : change.tone === 'better'
        ? { bg: c.okBg, fg: c.okFg, icon: 'trending-up' as const }
        : { bg: c.fill, fg: c.mut, icon: 'history' as const }
  const rows: { label: string; value: string; color: string }[] = []
  const signed = (value: number, goodWhenUp: boolean) =>
    Math.abs(value) < 0.05 ? c.mut : value > 0 === goodWhenUp ? c.okFg : c.badFg

  if (change.score) {
    const { from, to, delta } = change.score
    rows.push({
      label: 'Safety score',
      value: delta === 0 ? `${to} (no change)` : `${from} → ${to} (${delta > 0 ? '+' : ''}${delta})`,
      color: signed(delta, true),
    })
  }
  if (change.liquidity && change.liquidityPct !== null) {
    rows.push({
      label: 'Liquidity',
      value: `${formatUsd(change.liquidity.from)} → ${formatUsd(change.liquidity.to)} (${formatPct(change.liquidityPct, 0)})`,
      color: signed(change.liquidityPct, true),
    })
  }
  if (change.pricePct !== null) {
    rows.push({ label: 'Price', value: formatPct(change.pricePct), color: signed(change.pricePct, true) })
  }
  if (rows.length === 0) return null

  return (
    <View style={[cardSurface(c), styles.card]} accessibilityRole="summary">
      <View style={styles.head}>
        <View style={[styles.badge, { backgroundColor: tone.bg }]}>
          <MaterialIcons name={tone.icon} size={18} color={tone.fg} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText style={styles.title}>{change.headline}</AppText>
          <AppText style={[styles.sub, { color: c.mut }]}>
            Compared with your check {formatGap(now - change.since)} ago
          </AppText>
        </View>
      </View>
      {rows.map((row) => (
        <View key={row.label} style={styles.row}>
          <AppText style={[styles.label, { color: c.mut }]}>{row.label}</AppText>
          <AppText style={[styles.value, { color: row.color }]} numberOfLines={1}>
            {row.value}
          </AppText>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, gap: 10, padding: 18 },
  head: { alignItems: 'center', flexDirection: 'row', gap: 12, marginBottom: 2 },
  badge: { alignItems: 'center', borderRadius: 12, height: 36, justifyContent: 'center', width: 36 },
  title: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
  sub: { fontSize: 13, lineHeight: 18 },
  row: { alignItems: 'center', flexDirection: 'row', gap: 12, justifyContent: 'space-between' },
  label: { fontSize: 14, lineHeight: 20 },
  value: { flexShrink: 1, fontSize: 14, fontWeight: '700', lineHeight: 20, textAlign: 'right' },
})
