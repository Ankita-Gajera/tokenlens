import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { Linking, Pressable, StyleSheet, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { RiskColors } from '@/constants/risk'
import type { WhaleMoves } from '@/lib/api'
import { formatTimeAgo, formatUsd } from '@/lib/format'
import { ellipsify } from '@/utils/ellipsify'
import { ScanUiCard } from './scan-ui-card'

export function ScanUiWhales({ whales }: { whales: WhaleMoves }) {
  const rows = whales.largest.filter((trade) => trade.usd > 0)
  if (rows.length === 0) return null
  const seller = whales.topSeller
  const dominant = seller && seller.sharePct !== null && seller.sharePct >= 40 && seller.usd >= 500

  return (
    <ScanUiCard title="Biggest recent trades">
      {dominant ? (
        <View style={styles.callout}>
          <MaterialIcons name="error" size={20} color={RiskColors.warn} />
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
            style={styles.row}
          >
            <MaterialIcons
              name={sell ? 'south-east' : 'north-east'}
              size={20}
              color={sell ? RiskColors.danger : RiskColors.ok}
            />
            <View style={{ flex: 1 }}>
              <AppText style={styles.title}>
                {sell ? 'Sold' : 'Bought'} {formatUsd(trade.usd)}
              </AppText>
              <AppText style={styles.muted}>
                {trade.wallet ? ellipsify(trade.wallet, 4) : 'Unknown wallet'}
                {trade.at ? ` · ${formatTimeAgo(trade.at)}` : ''}
              </AppText>
            </View>
            {trade.txHash ? <MaterialIcons name="open-in-new" size={18} color="#8a9299" /> : null}
          </Pressable>
        )
      })}
    </ScanUiCard>
  )
}

const styles = StyleSheet.create({
  callout: { alignItems: 'flex-start', flexDirection: 'row', gap: 8 },
  calloutText: { flex: 1, fontSize: 13.5, lineHeight: 19 },
  row: { alignItems: 'center', flexDirection: 'row', gap: 10, minHeight: 48 },
  title: { fontSize: 15, fontWeight: '600', lineHeight: 21 },
  muted: { fontSize: 12.5, lineHeight: 17, opacity: 0.65 },
})
