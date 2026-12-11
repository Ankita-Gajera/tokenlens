import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { Linking, Pressable, StyleSheet, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { useStyles, useTheme } from '@/components/theme/theme-provider'
import type { ThemeColors } from '@/constants/theme'
import type { WhaleMoves } from '@/lib/api'
import { formatTimeAgo, formatUsd } from '@/lib/format'
import { ellipsify } from '@/utils/ellipsify'
import { ScanUiCard } from './scan-ui-card'

export function ScanUiWhales({ whales }: { whales: WhaleMoves }) {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const rows = whales.largest.filter((trade) => trade.usd > 0)
  if (rows.length === 0) return null
  const seller = whales.topSeller
  const dominant = seller && seller.sharePct !== null && seller.sharePct >= 40 && seller.usd >= 500

  return (
    <ScanUiCard title="Biggest recent trades">
      {dominant ? (
        <View style={styles.callout}>
          <MaterialIcons name="error" size={20} color={c.warnFg} />
          <AppText style={styles.calloutText}>
            One wallet ({ellipsify(seller.wallet, 4)}) made {seller.sharePct!.toFixed(0)}% of the recent selling,{' '}
            {formatUsd(seller.usd)} in total.
          </AppText>
        </View>
      ) : null}
      {rows.map((trade, index) => {
        const sell = trade.kind === 'sell'
        return (
          <Pressable
            key={`${trade.txHash}-${index}`}
            accessibilityRole="link"
            accessibilityLabel={`${sell ? 'Sold' : 'Bought'} ${formatUsd(trade.usd)}. Open transaction.`}
            disabled={!trade.txHash}
            onPress={() => void Linking.openURL(`https://solscan.io/tx/${trade.txHash}`).catch(() => {})}
            style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
          >
            <View style={[styles.badge, { backgroundColor: sell ? c.badBg : c.okBg }]}>
              <MaterialIcons name={sell ? 'south-east' : 'north-east'} size={18} color={sell ? c.badFg : c.okFg} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText style={styles.title}>
                {sell ? 'Sold' : 'Bought'} {formatUsd(trade.usd)}
              </AppText>
              <AppText style={styles.muted}>
                {trade.wallet ? ellipsify(trade.wallet, 4) : 'Unknown wallet'}
                {trade.at ? ` · ${formatTimeAgo(trade.at)}` : ''}
              </AppText>
            </View>
            {trade.txHash ? <MaterialIcons name="open-in-new" size={18} color={c.mut} /> : null}
          </Pressable>
        )
      })}
    </ScanUiCard>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    callout: {
      alignItems: 'flex-start',
      backgroundColor: c.warnBg,
      borderRadius: 16,
      flexDirection: 'row',
      gap: 8,
      padding: 12,
    },
    calloutText: { color: c.warnFg, flex: 1, fontSize: 13.5, fontWeight: '600', lineHeight: 19 },
    row: { alignItems: 'center', flexDirection: 'row', gap: 12, minHeight: 48 },
    badge: { alignItems: 'center', borderRadius: 12, height: 36, justifyContent: 'center', width: 36 },
    title: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
    muted: { color: c.mut, fontSize: 13, lineHeight: 18 },
  })
