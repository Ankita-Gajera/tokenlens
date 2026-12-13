import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import Clipboard from '@react-native-clipboard/clipboard'
import { router, Stack } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppButton } from '@/components/app-button'
import { AppText } from '@/components/app-text'
import { cardSurface, useStyles, useTheme } from '@/components/theme/theme-provider'
import { Rise, Skeleton } from '@/components/ui/rise'
import { TokenLogo } from '@/components/ui/token-logo'
import type { ThemeColors } from '@/constants/theme'
import type { ScanReport } from '@/lib/api'
import { formatPct, formatPrice } from '@/lib/format'
import { isSolanaAddress } from '@/lib/parse-scan'
import { compareScans } from '@/lib/scan-history'
import { ellipsify } from '@/utils/ellipsify'
import { formatError } from '@/utils/format-error'
import { showToast } from '@/utils/show-toast'
import { CoingeckoAttribution } from './coingecko-attribution'
import { ScanFeatureBuy } from './scan-feature-buy'
import { ScanUiChart } from './scan-ui-chart'
import { ScanUiChecks } from './scan-ui-checks'
import { ScanUiHolders, ScanUiMarket, ScanUiPools, ScanUiTrades } from './scan-ui-market'
import { ScanUiSince } from './scan-ui-since'
import { ScanUiVerdict } from './scan-ui-verdict'
import { ScanUiWhales } from './scan-ui-whales'
import { useMarkWatchSeen } from '@/components/watch/use-watchlist'
import { WatchToggle } from '@/components/watch/watch-toggle'
import { useRecentScans, useRememberScan } from './use-recent-scans'
import { useScanReport } from './use-scan-report'

/** True once `active` has stayed true for `delayMs`. */
function useSlow(active: boolean, delayMs: number) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => setSlow(true), delayMs)
    return () => clearTimeout(timer)
  }, [active, delayMs])
  return active && slow
}

/** A full-screen message with an icon: used for the invalid, error and not-found states. */
function Notice({
  icon,
  title,
  text,
  action,
}: {
  icon: keyof typeof MaterialIcons.glyphMap
  title: string
  text: string
  action?: { label: string; onPress: () => void }
}) {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.center}>
      <View style={styles.noticeIcon}>
        <MaterialIcons name={icon} size={30} color={c.primaryInk} />
      </View>
      <AppText type="subtitle" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      <AppText style={styles.muted}>{text}</AppText>
      {action ? (
        <AppButton variant="filled" style={{ alignSelf: 'stretch', marginTop: 8 }} onPress={action.onPress}>
          {action.label}
        </AppButton>
      ) : null}
    </View>
  )
}

/** The report's outline in grey blocks while the checks run. */
function Loading({ slow }: { slow: boolean }) {
  const styles = useStyles(makeStyles)
  return (
    <View style={[styles.content, { flex: 1 }]} accessibilityLabel="Checking liquidity, holders and recent trades">
      <View style={styles.header}>
        <Skeleton style={{ borderRadius: 27, height: 54, width: 54 }} />
        <View style={{ flex: 1, gap: 8 }}>
          <Skeleton style={{ height: 16, width: 130 }} />
          <Skeleton style={{ height: 12, width: 180 }} />
        </View>
      </View>
      <Skeleton style={{ borderRadius: 28, height: 260 }} />
      <Skeleton style={{ borderRadius: 20, height: 62 }} />
      <Skeleton style={{ borderRadius: 20, height: 62 }} />
      <Skeleton style={{ borderRadius: 20, height: 62 }} />
      <AppText style={styles.muted}>
        {slow
          ? 'The server is waking up. The first scan after a quiet period can take up to a minute.'
          : 'Checking liquidity, holders and recent trades…'}
      </AppText>
    </View>
  )
}

function shareReport(report: ScanReport) {
  const name = report.symbol ? `$${report.symbol}` : ellipsify(report.address, 4)
  const score = report.verdict.score === null ? '' : ` Safety score ${report.verdict.score}/100.`
  void Share.share({
    message: `${name} on TokenLens: ${report.verdict.headline}.${score}\nhttps://solscan.io/token/${report.address}`,
  }).catch(() => {})
}

export function ScanFeatureReport({ address }: { address: string }) {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const valid = isSolanaAddress(address ?? '')
  const query = useScanReport(valid ? address : '')
  const { mutate: remember } = useRememberScan()
  const report = query.data
  const slow = useSlow(query.isPending, 6000)
  const [buying, setBuying] = useState(false)

  const recent = useRecentScans()
  const { mutate: markSeen } = useMarkWatchSeen()

  // Reading the report is what an alert asks for, so its "new" mark is cleared here.
  useEffect(() => {
    if (report?.found) markSeen(report.address)
  }, [report, markSeen])

  useEffect(() => {
    if (report?.found) remember(report)
  }, [report, remember])

  // The saved entry for this token carries the earlier check it should be compared with.
  const saved = recent.data?.find((item) => item.address === address)
  const change = useMemo(
    () => (report?.found && saved?.prev ? compareScans(saved, saved.prev) : null),
    [report?.found, saved],
  )

  if (!valid) {
    return (
      <View style={styles.page}>
        <Notice icon="link-off" title="Not a Solana address" text="Go back and scan or paste a token address." />
      </View>
    )
  }

  if (query.isPending) {
    return (
      <View style={styles.page}>
        <Loading slow={slow} />
      </View>
    )
  }

  if (query.isError || !report) {
    return (
      <View style={styles.page}>
        <Notice
          icon="cloud-off"
          title="Could not load this token"
          text={formatError(query.error)}
          action={{ label: 'Try again', onPress: () => void query.refetch() }}
        />
      </View>
    )
  }

  const partial = report.found && report.missing.length > 0
  const dayChange = report.priceChange24hPct
  // The verdict should lead the screen: Buy is the loud action only when the score is clean.
  const calm = report.verdict.level !== 'low'

  return (
    <View style={styles.page}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable accessibilityLabel="Share this report" hitSlop={10} onPress={() => shareReport(report)}>
              <MaterialIcons name="ios-share" size={22} color={c.ink} />
            </Pressable>
          ),
        }}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: report.found ? 150 + insets.bottom : 48 }]}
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
        <Rise style={styles.header}>
          <TokenLogo uri={report.imageUrl} symbol={report.symbol} size={54} />
          <View style={{ flex: 1 }}>
            <AppText style={styles.name} numberOfLines={1}>
              {report.name ?? 'Unknown token'}
            </AppText>
            <Pressable
              accessibilityLabel="Copy token address"
              hitSlop={8}
              onPress={() => {
                Clipboard.setString(report.address)
                showToast('Address copied')
              }}
              style={styles.address}
            >
              <AppText style={styles.sub} numberOfLines={1}>
                {report.symbol ? `${report.symbol} · ` : ''}
                {ellipsify(report.address, 4)}
              </AppText>
              <MaterialIcons name="content-copy" size={13} color={c.mut} />
            </Pressable>
          </View>
          {report.found ? (
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <AppText style={styles.price}>{formatPrice(report.priceUsd)}</AppText>
              {dayChange === null ? null : (
                <View style={[styles.chip, { backgroundColor: dayChange >= 0 ? c.okBg : c.badBg }]}>
                  <AppText style={[styles.chipText, { color: dayChange >= 0 ? c.okFg : c.badFg }]}>
                    {formatPct(dayChange)}
                  </AppText>
                </View>
              )}
            </View>
          ) : null}
        </Rise>

        <Rise delay={80}>
          <ScanUiVerdict verdict={report.verdict} />
        </Rise>

        {report.found ? (
          <>
            {partial ? (
              <AppText style={styles.muted}>
                Some data could not be loaded right now, so those checks are marked as unknown.
              </AppText>
            ) : null}
            {change && saved ? <ScanUiSince change={change} now={saved.at} /> : null}
            <WatchToggle report={report} />
            <ScanUiChecks checks={report.checks} />
            {report.chart ? <ScanUiChart chart={report.chart} /> : null}
            <ScanUiMarket report={report} />
            <ScanUiTrades report={report} />
            {report.whales ? <ScanUiWhales whales={report.whales} /> : null}
            <ScanUiHolders report={report} />
            <ScanUiPools report={report} />
            <CoingeckoAttribution />
          </>
        ) : (
          <>
            <AppButton
              variant="tinted"
              icon="account-balance-wallet"
              onPress={() => router.push({ pathname: '/(tabs)/xray/[address]', params: { address } })}
            >
              X-ray it as a wallet instead
            </AppButton>
            <AppText style={styles.muted}>
              If this is a wallet address and not a token, X-ray shows what it holds and how risky those tokens are.
            </AppText>
            <CoingeckoAttribution />
          </>
        )}
      </ScrollView>

      {report.found ? (
        <View style={[styles.buyBar, { paddingBottom: Math.max(insets.bottom, 12) + 10 }]}>
          <AppButton variant={calm ? 'outline' : 'filled'} onPress={() => setBuying(true)}>
            Buy {report.symbol ?? 'this token'}
          </AppButton>
          {calm && report.verdict.score !== null ? (
            <AppText style={[styles.buyNote, { color: report.verdict.level === 'high' ? c.badFg : c.warnFg }]}>
              Score {report.verdict.score} · read the flags above before you buy
            </AppText>
          ) : null}
          <ScanFeatureBuy report={report} visible={buying} onClose={() => setBuying(false)} />
        </View>
      ) : null}
    </View>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    page: { backgroundColor: c.bg, flex: 1 },
    center: { alignItems: 'center', flex: 1, gap: 10, justifyContent: 'center', padding: 32 },
    noticeIcon: {
      alignItems: 'center',
      backgroundColor: c.primarySoft,
      borderRadius: 24,
      height: 68,
      justifyContent: 'center',
      marginBottom: 6,
      width: 68,
    },
    content: { alignSelf: 'center', gap: 24, maxWidth: 600, paddingHorizontal: 20, paddingTop: 8, width: '100%' },
    header: { alignItems: 'center', flexDirection: 'row', gap: 12 },
    name: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3, lineHeight: 26 },
    address: { alignItems: 'center', flexDirection: 'row', gap: 6 },
    sub: { color: c.mut, fontSize: 13, lineHeight: 18 },
    price: { fontSize: 18, fontWeight: '800', lineHeight: 24 },
    chip: { borderRadius: 9, paddingHorizontal: 8, paddingVertical: 1 },
    chipText: { fontSize: 12, fontWeight: '700', lineHeight: 18 },
    muted: { color: c.mut, fontSize: 14, lineHeight: 20, textAlign: 'center' },
    buyBar: {
      ...cardSurface(c),
      borderTopLeftRadius: 26,
      borderTopRightRadius: 26,
      bottom: 0,
      boxShadow: c.shadowRaised,
      gap: 8,
      left: 0,
      paddingHorizontal: 20,
      paddingTop: 14,
      position: 'absolute',
      right: 0,
    },
    buyNote: { fontSize: 12, fontWeight: '600', lineHeight: 16, textAlign: 'center' },
  })
