import { StyleSheet, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { RiskColors } from '@/constants/risk'
import type { ScanReport } from '@/lib/api'
import { formatAge, formatPct, formatUsd } from '@/lib/format'
import { ellipsify } from '@/utils/ellipsify'
import { ScanUiCard } from './scan-ui-card'

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <AppText style={styles.label}>{label}</AppText>
      <AppText style={[styles.value, color ? { color } : null]}>{value}</AppText>
    </View>
  )
}

export function ScanUiMarket({ report }: { report: ScanReport }) {
  const change = report.priceChange24hPct
  return (
    <ScanUiCard title="Market">
      <View style={styles.grid}>
        <Stat label="Liquidity" value={formatUsd(report.liquidityUsd)} />
        <Stat label="24h volume" value={formatUsd(report.volume24hUsd)} />
        <Stat label="Market cap" value={formatUsd(report.marketCapUsd ?? report.fdvUsd)} />
        <Stat
          label="24h change"
          value={formatPct(change)}
          color={change === null ? undefined : change >= 0 ? RiskColors.ok : RiskColors.danger}
        />
        <Stat label="Holders" value={report.holders.count?.toLocaleString('en-US') ?? '–'} />
        <Stat label="GT score" value={report.gtScore === null ? '–' : `${report.gtScore.toFixed(0)}/100`} />
      </View>
    </ScanUiCard>
  )
}

export function ScanUiPools({ report }: { report: ScanReport }) {
  if (report.pools.length === 0) return null
  return (
    <ScanUiCard title="Top pools">
      {report.pools.map((pool) => (
        <View key={pool.address} style={styles.line}>
          <View style={{ flex: 1 }}>
            <AppText style={styles.lineTitle} numberOfLines={1}>
              {pool.name}
            </AppText>
            <AppText style={styles.label}>
              {pool.dex ?? 'DEX'} · {formatAge(pool.createdAt)} old
            </AppText>
          </View>
          <AppText style={styles.value}>{formatUsd(pool.liquidityUsd)}</AppText>
        </View>
      ))}
    </ScanUiCard>
  )
}

export function ScanUiHolders({ report }: { report: ScanReport }) {
  const rows = report.holders.top.slice(0, 5)
  if (rows.length === 0) return null
  return (
    <ScanUiCard title="Largest holders">
      {rows.map((holder) => {
        const pct = holder.percentage ?? 0
        return (
          <View key={holder.address} style={{ gap: 4 }}>
            <View style={styles.line}>
              <AppText style={styles.lineTitle}>
                #{holder.rank} {ellipsify(holder.address, 4)}
              </AppText>
              <AppText style={styles.value}>{pct.toFixed(1)}%</AppText>
            </View>
            <View style={styles.track}>
              <View
                style={[
                  styles.bar,
                  {
                    width: `${Math.min(100, pct)}%`,
                    backgroundColor: pct >= 20 ? RiskColors.danger : pct >= 8 ? RiskColors.warn : RiskColors.ok,
                  },
                ]}
              />
            </View>
          </View>
        )
      })}
    </ScanUiCard>
  )
}

export function ScanUiTrades({ report }: { report: ScanReport }) {
  const trades = report.trades
  if (!trades || trades.count === 0 || trades.sellSharePct === null) return null
  const sell = trades.sellSharePct
  return (
    <ScanUiCard title={`Last ${trades.count} trades`}>
      <View style={[styles.track, { height: 10, flexDirection: 'row' }]}>
        <View style={{ flex: 100 - sell, backgroundColor: RiskColors.ok }} />
        <View style={{ flex: sell, backgroundColor: RiskColors.danger }} />
      </View>
      <View style={styles.line}>
        <AppText style={styles.label}>
          Bought {formatUsd(trades.buyVolumeUsd)} ({trades.buys})
        </AppText>
        <AppText style={styles.label}>
          Sold {formatUsd(trades.sellVolumeUsd)} ({trades.sells})
        </AppText>
      </View>
      <AppText style={styles.label}>Largest single sell: {formatUsd(trades.largestSellUsd)}</AppText>
    </ScanUiCard>
  )
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  stat: { width: '33.33%' },
  label: { fontSize: 12.5, lineHeight: 17, opacity: 0.65 },
  value: { fontSize: 16, fontWeight: '700', lineHeight: 22 },
  line: { alignItems: 'center', flexDirection: 'row', gap: 12, justifyContent: 'space-between' },
  lineTitle: { fontSize: 15, fontWeight: '600', lineHeight: 21 },
  track: { backgroundColor: '#8884', borderRadius: 6, height: 6, overflow: 'hidden' },
  bar: { borderRadius: 6, height: '100%' },
})
