import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Animated, Easing, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { AppButton } from '@/components/app-button'
import { AppText } from '@/components/app-text'
import { CoingeckoAttribution } from '@/components/scan/coingecko-attribution'
import { cardSurface, useStyles, useTheme } from '@/components/theme/theme-provider'
import { Rise, Skeleton } from '@/components/ui/rise'
import { TokenLogo } from '@/components/ui/token-logo'
import { verdictTone } from '@/constants/risk'
import type { ThemeColors } from '@/constants/theme'
import type { XrayReport, XrayToken } from '@/lib/api'
import { formatUsd } from '@/lib/format'
import { isSolanaAddress } from '@/lib/parse-scan'
import { ellipsify } from '@/utils/ellipsify'
import { formatError } from '@/utils/format-error'
import { useXray } from './use-xray'
import { XrayCleanup } from './xray-cleanup'

const LEVEL_ORDER = { high: 0, medium: 1, unknown: 2, low: 3 } as const

/** One slice of the risk bar. It grows from the left, each slice a beat after the last. */
function Segment({ flex, color, delay }: { flex: number; color: string; delay: number }) {
  const { reduceMotion } = useTheme()
  const [value] = useState(() => new Animated.Value(reduceMotion ? 1 : 0))
  useEffect(() => {
    if (reduceMotion) return
    const animation = Animated.timing(value, {
      toValue: 1,
      delay,
      duration: 700,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    })
    animation.start()
    return () => animation.stop()
  }, [delay, reduceMotion, value])
  return (
    <View style={{ flex }}>
      <Animated.View
        style={{
          backgroundColor: color,
          borderRadius: 5,
          flex: 1,
          transform: [{ scaleX: value }],
          transformOrigin: 'left',
        }}
      />
    </View>
  )
}

function Summary({ report, address }: { report: XrayReport; address: string }) {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const unchecked = Math.max(0, report.totalValueUsd - report.highRiskUsd - report.cautionUsd - report.lowRiskUsd)
  const segments = [
    { label: 'High risk', value: report.highRiskUsd, color: c.bad, bg: c.badBg, fg: c.badFg },
    { label: 'Caution', value: report.cautionUsd, color: c.warn, bg: c.warnBg, fg: c.warnFg },
    { label: 'Clear', value: report.lowRiskUsd, color: c.ok, bg: c.okBg, fg: c.okFg },
    { label: 'Not checked', value: unchecked, color: c.unknown, bg: c.fill, fg: c.mut },
  ].filter((segment) => segment.value > 0)
  const share = report.totalValueUsd > 0 ? (report.highRiskUsd / report.totalValueUsd) * 100 : 0
  const headline =
    report.highRiskUsd > 0
      ? `${formatUsd(report.highRiskUsd)} (${share.toFixed(0)}%) of this wallet is in high-risk tokens.`
      : report.cautionUsd > 0
        ? 'No high-risk tokens found, but some holdings have warning signs.'
        : report.scannedCount === 0
          ? 'No token here is worth $1 or more, so none was risk-checked. Tap any token to scan it.'
          : 'No risky tokens found among the holdings we checked.'
  const tone = verdictTone(c, report.highRiskUsd > 0 ? 'high' : report.cautionUsd > 0 ? 'medium' : 'low')

  return (
    <View style={[cardSurface(c), styles.summary]}>
      <AppText style={styles.overline}>Total value · {ellipsify(address, 4)}</AppText>
      <AppText style={styles.total}>{formatUsd(report.totalValueUsd)}</AppText>
      {segments.length > 0 ? (
        <View style={styles.bar} accessibilityLabel={headline}>
          {segments.map((segment, index) => (
            <Segment key={segment.label} flex={segment.value} color={segment.color} delay={150 + index * 150} />
          ))}
        </View>
      ) : null}
      <View style={styles.legend}>
        {segments.map((segment) => (
          <View key={segment.label} style={[styles.legendTile, { backgroundColor: segment.bg }]}>
            <AppText style={[styles.legendValue, { color: segment.fg }]}>{formatUsd(segment.value)}</AppText>
            <AppText style={[styles.legendLabel, { color: segment.fg }]}>{segment.label}</AppText>
          </View>
        ))}
      </View>
      <AppText style={[styles.headline, { color: tone.fg }]}>{headline}</AppText>
    </View>
  )
}

function TokenRow({ token }: { token: XrayToken }) {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const level = token.verdict?.level
  const tone = level ? verdictTone(c, level) : null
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
      style={({ pressed }) => [styles.row, pressed ? { backgroundColor: c.primarySoft } : null]}
    >
      <TokenLogo uri={token.imageUrl} symbol={token.symbol} size={42} />
      <View style={{ flex: 1 }}>
        <AppText style={styles.rowTitle} numberOfLines={1}>
          {token.name ?? token.symbol ?? ellipsify(token.mint, 4)}
        </AppText>
        <AppText style={[styles.rowSub, { color: tone ? tone.fg : c.mut }]} numberOfLines={1}>
          {status}
        </AppText>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <AppText style={styles.value}>{formatUsd(token.valueUsd)}</AppText>
        {token.verdict?.score != null && tone ? (
          <View style={[styles.scorePill, { backgroundColor: tone.bg }]}>
            <AppText style={[styles.scoreText, { color: tone.fg }]}>{token.verdict.score}</AppText>
          </View>
        ) : null}
      </View>
    </Pressable>
  )
}

function Notice({
  icon,
  title,
  lines,
  action,
}: {
  icon: keyof typeof MaterialIcons.glyphMap
  title: string
  lines: string[]
  action?: { label: string; onPress: () => void }
}) {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  return (
    <View style={[styles.page, styles.center]}>
      <View style={styles.noticeIcon}>
        <MaterialIcons name={icon} size={30} color={c.primaryInk} />
      </View>
      <AppText type="subtitle" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      {lines.map((line) => (
        <AppText key={line} style={styles.centerText}>
          {line}
        </AppText>
      ))}
      {action ? (
        <AppButton variant="filled" style={{ alignSelf: 'stretch', marginTop: 8 }} onPress={action.onPress}>
          {action.label}
        </AppButton>
      ) : null}
    </View>
  )
}

export function XrayFeatureReport({ address }: { address: string }) {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const valid = isSolanaAddress(address ?? '')
  const query = useXray(valid ? address : '')

  if (!valid) {
    return (
      <Notice icon="link-off" title="Not a Solana address" lines={['Go back and paste or scan a wallet address.']} />
    )
  }
  if (query.isPending) {
    return (
      <View style={[styles.page, styles.content]} accessibilityLabel="Reading the wallet and checking each token">
        <Skeleton style={{ borderRadius: 28, height: 220 }} />
        <Skeleton style={{ borderRadius: 20, height: 64 }} />
        <Skeleton style={{ borderRadius: 20, height: 64 }} />
        <Skeleton style={{ borderRadius: 20, height: 64 }} />
        <AppText style={styles.centerText}>
          Reading the wallet and checking each token. This can take up to a minute for a large wallet.
        </AppText>
      </View>
    )
  }
  if (query.isError) {
    return (
      <Notice
        icon="cloud-off"
        title="Could not X-ray this wallet"
        lines={[formatError(query.error)]}
        action={{ label: 'Try again', onPress: () => void query.refetch() }}
      />
    )
  }
  if (query.data.empty) {
    return (
      <Notice
        icon="account-balance-wallet"
        title="This wallet is empty"
        lines={[`${ellipsify(address, 6)} holds no SOL and no tokens on mainnet.`]}
      />
    )
  }

  const { report, skipped, seekerVerified } = query.data
  const tokens = [...report.tokens].sort((a, b) => {
    const rank = (t: XrayToken) => (t.verdict ? LEVEL_ORDER[t.verdict.level] : t.isNative ? 4 : 5)
    return rank(a) - rank(b) || (b.valueUsd ?? -1) - (a.valueUsd ?? -1)
  })
  const notes = [
    report.scannedCount < report.tokens.filter((t) => t.listed && !t.isNative).length
      ? report.scannedCount === 0
        ? 'Tokens worth less than $1 are not checked automatically. Tap any token to scan it.'
        : `The ${report.scannedCount} most valuable ${report.scannedCount === 1 ? 'token was' : 'tokens were'} fully checked. Tap any other token to scan it.`
      : null,
    report.unlistedCount > 0
      ? `${report.unlistedCount} ${report.unlistedCount === 1 ? 'token has' : 'tokens have'} no market and ${report.unlistedCount === 1 ? 'is' : 'are'} not counted in the value.`
      : null,
    skipped > 0 ? `${skipped} more tokens were left out because this wallet is very large.` : null,
  ].filter(Boolean)

  return (
    <View style={styles.page}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={c.primary}
            colors={[c.primary]}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {seekerVerified ? (
          <View style={styles.seekerBadge}>
            <MaterialIcons name="verified" size={16} color={c.primaryInk} />
            <AppText style={styles.seekerText}>Seeker verified · {report.scannedCount} tokens fully checked</AppText>
          </View>
        ) : null}
        <Rise>
          <Summary report={report} address={address} />
        </Rise>
        <XrayCleanup address={address} onDone={() => void query.refetch()} />
        <View style={{ gap: 12 }}>
          <View style={styles.sectionRow}>
            <AppText style={styles.section}>Holdings</AppText>
            <AppText style={styles.count}>{tokens.length} tokens</AppText>
          </View>
          <View style={[cardSurface(c), styles.list]}>
            {tokens.map((token, index) => (
              <Rise key={token.mint} delay={Math.min(index, 8) * 60}>
                <TokenRow token={token} />
              </Rise>
            ))}
          </View>
        </View>
        {notes.map((note) => (
          <AppText key={note} style={styles.note}>
            {note}
          </AppText>
        ))}
        <CoingeckoAttribution />
      </ScrollView>
    </View>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    page: { backgroundColor: c.bg, flex: 1 },
    center: { alignItems: 'center', gap: 10, justifyContent: 'center', padding: 32 },
    noticeIcon: {
      alignItems: 'center',
      backgroundColor: c.primarySoft,
      borderRadius: 24,
      height: 68,
      justifyContent: 'center',
      marginBottom: 6,
      width: 68,
    },
    centerText: { color: c.mut, fontSize: 14, lineHeight: 20, textAlign: 'center' },
    content: {
      alignSelf: 'center',
      gap: 24,
      maxWidth: 600,
      paddingBottom: 48,
      paddingHorizontal: 20,
      paddingTop: 8,
      width: '100%',
    },
    seekerBadge: {
      alignItems: 'center',
      alignSelf: 'flex-start',
      backgroundColor: c.primarySoft,
      borderRadius: 16,
      flexDirection: 'row',
      gap: 6,
      marginBottom: -8,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    seekerText: { color: c.primaryInk, fontSize: 13, fontWeight: '700', lineHeight: 18 },
    summary: { borderRadius: 28, padding: 22 },
    overline: { color: c.mut, fontSize: 13, fontWeight: '700', lineHeight: 18 },
    total: { fontSize: 38, fontWeight: '800', letterSpacing: -1.2, lineHeight: 46, marginTop: 2 },
    bar: { flexDirection: 'row', gap: 4, height: 10, marginTop: 16 },
    legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
    legendTile: { borderRadius: 14, flexBasis: '28%', flexGrow: 1, paddingHorizontal: 12, paddingVertical: 10 },
    legendValue: { fontSize: 15, fontWeight: '800', lineHeight: 21 },
    legendLabel: { fontSize: 12, lineHeight: 16 },
    headline: { fontSize: 14, fontWeight: '600', lineHeight: 20, marginTop: 14 },
    section: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2, lineHeight: 24 },
    sectionRow: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' },
    count: { color: c.mut, fontSize: 13, fontWeight: '700', lineHeight: 18 },
    list: { borderRadius: 24, overflow: 'hidden', paddingVertical: 6 },
    row: {
      alignItems: 'center',
      flexDirection: 'row',
      gap: 12,
      minHeight: 64,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    rowTitle: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
    rowSub: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
    value: { fontSize: 15, fontWeight: '800', lineHeight: 21 },
    scorePill: { borderRadius: 9, paddingHorizontal: 8, paddingVertical: 1 },
    scoreText: { fontSize: 12, fontWeight: '800', lineHeight: 17 },
    note: { color: c.mut, fontSize: 13, lineHeight: 19 },
  })
