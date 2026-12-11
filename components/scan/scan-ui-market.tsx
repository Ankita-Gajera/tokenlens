import { StyleSheet, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { cardSurface, useStyles, useTheme } from '@/components/theme/theme-provider'
import type { ThemeColors } from '@/constants/theme'
import type { ScanReport } from '@/lib/api'
import { formatAge, formatPct, formatUsd } from '@/lib/format'
import { ellipsify } from '@/utils/ellipsify'
import { ScanUiCard } from './scan-ui-card'

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  return (
    <View style={[cardSurface(c), styles.stat]}>
      <AppText style={styles.label}>{label}</AppText>
      <AppText style={[styles.statValue, color ? { color } : null]}>{value}</AppText>
    </View>
  )
}

export function ScanUiMarket({ report }: { report: ScanReport }) {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const change = report.priceChange24hPct
  return (
    <View style={{ gap: 12 }}>
      <AppText style={styles.section}>Market</AppText>
      <View style={styles.grid}>
        <Stat label="Liquidity" value={formatUsd(report.liquidityUsd)} />
        <Stat label="24h volume" value={formatUsd(report.volume24hUsd)} />
        <Stat label="Market cap" value={formatUsd(report.marketCapUsd ?? report.fdvUsd)} />
        <Stat
          label="24h change"
          value={formatPct(change)}
          color={change === null ? undefined : change >= 0 ? c.okFg : c.badFg}
        />
        <Stat label="Holders" value={report.holders.count?.toLocaleString('en-US') ?? '–'} />
        <Stat label="GT score" value={report.gtScore === null ? '–' : `${report.gtScore.toFixed(0)}/100`} />
      </View>
    </View>
  )
}

export function ScanUiPools({ report }: { report: ScanReport }) {
  const styles = useStyles(makeStyles)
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
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const rows = report.holders.top.slice(0, 5)
  if (rows.length === 0) return null
  return (
    <ScanUiCard title="Largest holders">
      {rows.map((holder) => {
        const pct = holder.percentage ?? 0
        return (
          <View key={holder.address} style={{ gap: 6 }}>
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
                  { width: `${Math.min(100, pct)}%`, backgroundColor: pct >= 20 ? c.bad : pct >= 8 ? c.warn : c.ok },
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
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const trades = report.trades
  if (!trades || trades.count === 0 || trades.sellSharePct === null) return null
  const sell = trades.sellSharePct
  return (
    <ScanUiCard title="Buying and selling" right={`Last ${trades.count} trades`}>
      <View style={styles.split}>
        <View style={{ backgroundColor: c.ok, borderRadius: 5, flex: Math.max(1, 100 - sell) }} />
        <View style={{ backgroundColor: c.bad, borderRadius: 5, flex: Math.max(1, sell) }} />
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

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    section: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2, lineHeight: 24 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    stat: { borderRadius: 20, flexBasis: '45%', flexGrow: 1, paddingHorizontal: 16, paddingVertical: 14 },
    statValue: { fontSize: 19, fontWeight: '800', letterSpacing: -0.3, lineHeight: 26 },
    label: { color: c.mut, fontSize: 13, lineHeight: 18 },
    value: { fontSize: 15, fontWeight: '800', lineHeight: 21 },
    line: { alignItems: 'center', flexDirection: 'row', gap: 12, justifyContent: 'space-between' },
    lineTitle: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
    track: { backgroundColor: c.fill, borderRadius: 4, height: 8, overflow: 'hidden' },
    bar: { borderRadius: 4, height: '100%' },
    split: { flexDirection: 'row', gap: 4, height: 10 },
  })
