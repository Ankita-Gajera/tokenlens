import { Image } from 'expo-image'
import { router } from 'expo-router'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { AppButton } from '@/components/app-button'
import { AppText } from '@/components/app-text'
import { AppView } from '@/components/app-view'
import { CoingeckoAttribution } from '@/components/scan/coingecko-attribution'
import { ScanUiCard } from '@/components/scan/scan-ui-card'
import { RiskColors, verdictColor } from '@/constants/risk'
import { useThemeColor } from '@/hooks/use-theme-color'
import type { XrayReport, XrayToken } from '@/lib/api'
import { formatUsd } from '@/lib/format'
import { isSolanaAddress } from '@/lib/parse-scan'
import { ellipsify } from '@/utils/ellipsify'
import { formatError } from '@/utils/format-error'
import { useXray } from './use-xray'
import { XrayCleanup } from './xray-cleanup'

const LEVEL_ORDER = { high: 0, medium: 1, unknown: 2, low: 3 } as const

function Summary({ report }: { report: XrayReport }) {
  const unchecked = Math.max(0, report.totalValueUsd - report.highRiskUsd - report.cautionUsd - report.lowRiskUsd)
  const segments = [
    { label: 'High risk', value: report.highRiskUsd, color: RiskColors.danger },
    { label: 'Be careful', value: report.cautionUsd, color: RiskColors.warn },
    { label: 'No major red flags', value: report.lowRiskUsd, color: RiskColors.ok },
    { label: 'Not checked', value: unchecked, color: RiskColors.unknown },
  ]
  const share = report.totalValueUsd > 0 ? (report.highRiskUsd / report.totalValueUsd) * 100 : 0
  const headline =
    report.highRiskUsd > 0
      ? `${formatUsd(report.highRiskUsd)} (${share.toFixed(0)}%) of this wallet is in high-risk tokens.`
      : report.cautionUsd > 0
        ? 'No high-risk tokens found, but some holdings have warning signs.'
        : 'No risky tokens found among the holdings we checked.'

  return (
    <ScanUiCard>
      <AppText style={styles.muted}>Total value</AppText>
      <AppText style={styles.total}>{formatUsd(report.totalValueUsd)}</AppText>
      <AppText style={styles.headline}>{headline}</AppText>
      {report.totalValueUsd > 0 ? (
        <View style={styles.bar} accessibilityLabel={headline}>
          {segments
            .filter((segment) => segment.value > 0)
            .map((segment) => (
              <View
                key={segment.label}
                style={{ backgroundColor: segment.color, borderRadius: 4, flex: segment.value }}
              />
            ))}
        </View>
      ) : null}
      {segments
        .filter((segment) => segment.value > 0)
        .map((segment) => (
          <View key={segment.label} style={styles.legendRow}>
            <View style={[styles.swatch, { backgroundColor: segment.color }]} />
            <AppText style={[styles.small, { flex: 1 }]}>{segment.label}</AppText>
            <AppText style={styles.smallStrong}>{formatUsd(segment.value)}</AppText>
          </View>
        ))}
    </ScanUiCard>
  )
}

function TokenRow({ token }: { token: XrayToken }) {
  const borderColor = useThemeColor({}, 'border')
  const level = token.verdict?.level
  const status = token.isNative
    ? 'Native SOL'
    : token.verdict
      ? (token.topIssue ?? token.verdict.headline)
      : token.listed
        ? 'Not checked yet. Tap to scan.'
        : 'No market found for this token'

  return (
    <Pressable
      accessibilityRole="button"
      disabled={token.isNative || !token.listed}
      onPress={() => router.push({ pathname: '/(tabs)/scan/[address]', params: { address: token.mint } })}
      style={[styles.row, { borderColor }]}
    >
      {token.imageUrl ? (
        <Image source={{ uri: token.imageUrl }} style={styles.logo} contentFit="cover" />
      ) : (
        <View style={[styles.logo, styles.logoFallback]}>
          <AppText lightColor="#fff" darkColor="#fff" style={{ fontWeight: '800' }}>
            {(token.symbol ?? '?').slice(0, 1).toUpperCase()}
          </AppText>
        </View>
      )}
      <View style={{ flex: 1 }}>
        <AppText type="defaultSemiBold" numberOfLines={1}>
          {token.symbol ?? ellipsify(token.mint, 4)}
        </AppText>
        <View style={styles.statusRow}>
          {level ? <View style={[styles.dot, { backgroundColor: verdictColor(level) }]} /> : null}
          <AppText style={[styles.small, { flex: 1 }]} numberOfLines={1}>
            {level ? `${token.verdict!.headline}${token.topIssue ? `: ${token.topIssue}` : ''}` : status}
          </AppText>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <AppText style={styles.smallStrong}>{formatUsd(token.valueUsd)}</AppText>
        {token.verdict?.score != null ? <AppText style={styles.small}>Score {token.verdict.score}</AppText> : null}
      </View>
    </Pressable>
  )
}

export function XrayFeatureReport({ address }: { address: string }) {
  const valid = isSolanaAddress(address ?? '')
  const query = useXray(valid ? address : '')

  if (!valid) {
    return (
      <AppView style={styles.center}>
        <AppText type="subtitle">Not a Solana address</AppText>
        <AppText style={styles.centerText}>Go back and paste or scan a wallet address.</AppText>
      </AppView>
    )
  }
  if (query.isPending) {
    return (
      <AppView style={styles.center}>
        <ActivityIndicator size="large" />
        <AppText style={styles.centerText}>Reading the wallet and checking each token…</AppText>
        <AppText style={styles.centerText}>This can take up to a minute for a large wallet.</AppText>
      </AppView>
    )
  }
  if (query.isError) {
    return (
      <AppView style={styles.center}>
        <AppText type="subtitle">Could not X-ray this wallet</AppText>
        <AppText style={styles.centerText}>{formatError(query.error)}</AppText>
        <AppButton variant="filled" onPress={() => void query.refetch()}>
          Try again
        </AppButton>
      </AppView>
    )
  }
  if (query.data.empty) {
    return (
      <AppView style={styles.center}>
        <AppText type="subtitle">This wallet is empty</AppText>
        <AppText style={styles.centerText}>{ellipsify(address, 6)} holds no SOL and no tokens on mainnet.</AppText>
      </AppView>
    )
  }

  const { report, skipped, seekerVerified } = query.data
  const tokens = [...report.tokens].sort((a, b) => {
    const rank = (t: XrayToken) => (t.verdict ? LEVEL_ORDER[t.verdict.level] : t.isNative ? 4 : 5)
    return rank(a) - rank(b) || (b.valueUsd ?? -1) - (a.valueUsd ?? -1)
  })
  const notes = [
    report.scannedCount < report.tokens.filter((t) => t.listed && !t.isNative).length
      ? `The ${report.scannedCount} most valuable tokens were fully checked. Tap any other token to scan it.`
      : null,
    report.unlistedCount > 0 ? `${report.unlistedCount} tokens have no market and are not counted in the value.` : null,
    skipped > 0 ? `${skipped} more tokens were left out because this wallet is very large.` : null,
  ].filter(Boolean)

  return (
    <AppView style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}
      >
        <AppText style={styles.small}>Wallet {ellipsify(address, 6)} · read-only</AppText>
        {seekerVerified ? (
          <View style={styles.seekerBadge}>
            <AppText style={styles.seekerText}>Seeker verified · {report.scannedCount} tokens fully checked</AppText>
          </View>
        ) : null}
        <Summary report={report} />
        <XrayCleanup address={address} onDone={() => void query.refetch()} />
        <ScanUiCard title={`Holdings (${tokens.length})`}>
          {tokens.map((token) => (
            <TokenRow key={token.mint} token={token} />
          ))}
        </ScanUiCard>
        {notes.map((note) => (
          <AppText key={note} style={styles.small}>
            {note}
          </AppText>
        ))}
        <CoingeckoAttribution />
      </ScrollView>
    </AppView>
  )
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', flex: 1, gap: 14, justifyContent: 'center', padding: 28 },
  seekerBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#2f7fd8',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  seekerText: { color: 'white', fontSize: 13, fontWeight: '700', lineHeight: 18 },
  centerText: { fontSize: 14, lineHeight: 20, opacity: 0.7, textAlign: 'center' },
  content: { gap: 14, padding: 16, paddingBottom: 48 },
  muted: { fontSize: 13, lineHeight: 18, opacity: 0.65 },
  total: { fontSize: 32, fontWeight: '800', lineHeight: 38 },
  headline: { fontSize: 15, lineHeight: 21 },
  bar: { flexDirection: 'row', gap: 2, height: 12 },
  legendRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  swatch: { borderRadius: 3, height: 12, width: 12 },
  small: { fontSize: 13, lineHeight: 18, opacity: 0.7 },
  smallStrong: { fontSize: 14, fontWeight: '700', lineHeight: 20 },
  row: {
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 12,
    minHeight: 60,
    paddingVertical: 8,
  },
  statusRow: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  dot: { borderRadius: 5, height: 10, width: 10 },
  logo: { borderRadius: 18, height: 36, width: 36 },
  logoFallback: { alignItems: 'center', backgroundColor: '#7b8794', justifyContent: 'center' },
})
