import Clipboard from '@react-native-clipboard/clipboard'
import { Image } from 'expo-image'
import { useEffect } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import Snackbar from 'react-native-snackbar'
import { AppButton } from '@/components/app-button'
import { AppText } from '@/components/app-text'
import { AppView } from '@/components/app-view'
import { formatPrice } from '@/lib/format'
import { isSolanaAddress } from '@/lib/parse-scan'
import { ellipsify } from '@/utils/ellipsify'
import { formatError } from '@/utils/format-error'
import { CoingeckoAttribution } from './coingecko-attribution'
import { ScanFeatureBuy } from './scan-feature-buy'
import { ScanUiChecks } from './scan-ui-checks'
import { ScanUiHolders, ScanUiMarket, ScanUiPools, ScanUiTrades } from './scan-ui-market'
import { ScanUiVerdict } from './scan-ui-verdict'
import { useRememberScan } from './use-recent-scans'
import { useScanReport } from './use-scan-report'

export function ScanFeatureReport({ address }: { address: string }) {
  const valid = isSolanaAddress(address ?? '')
  const query = useScanReport(valid ? address : '')
  const { mutate: remember } = useRememberScan()
  const report = query.data

  useEffect(() => {
    if (report?.found) remember(report)
  }, [report, remember])

  if (!valid) {
    return (
      <AppView style={styles.center}>
        <AppText type="subtitle">Not a Solana address</AppText>
        <AppText style={styles.muted}>Go back and scan or paste a token address.</AppText>
      </AppView>
    )
  }

  if (query.isPending) {
    return (
      <AppView style={styles.center}>
        <ActivityIndicator size="large" />
        <AppText style={styles.muted}>Checking liquidity, holders and recent trades…</AppText>
      </AppView>
    )
  }

  if (query.isError || !report) {
    return (
      <AppView style={styles.center}>
        <AppText type="subtitle">Could not load this token</AppText>
        <AppText style={styles.muted}>{formatError(query.error)}</AppText>
        <AppButton variant="filled" onPress={() => void query.refetch()}>
          Try again
        </AppButton>
      </AppView>
    )
  }

  const partial = report.found && report.missing.length > 0

  return (
    <AppView style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}
      >
        <View style={styles.header}>
          {report.imageUrl ? (
            <Image source={{ uri: report.imageUrl }} style={styles.logo} contentFit="cover" />
          ) : (
            <View style={[styles.logo, styles.logoFallback]}>
              <AppText lightColor="#fff" darkColor="#fff" style={{ fontWeight: '800' }}>
                {(report.symbol ?? '?').slice(0, 1).toUpperCase()}
              </AppText>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <AppText type="subtitle" numberOfLines={1}>
              {report.name ?? 'Unknown token'}
            </AppText>
            <Pressable
              accessibilityLabel="Copy token address"
              hitSlop={8}
              onPress={() => {
                Clipboard.setString(report.address)
                Snackbar.show({ text: 'Address copied', duration: Snackbar.LENGTH_SHORT })
              }}
            >
              <AppText style={styles.muted}>
                {report.symbol ? `$${report.symbol} · ` : ''}
                {ellipsify(report.address, 5)} ⧉
              </AppText>
            </Pressable>
          </View>
          {report.found ? <AppText style={styles.price}>{formatPrice(report.priceUsd)}</AppText> : null}
        </View>

        <ScanUiVerdict verdict={report.verdict} />

        {report.found ? (
          <>
            {partial ? (
              <AppText style={styles.muted}>
                Some data could not be loaded right now, so those checks are marked as unknown.
              </AppText>
            ) : null}
            <ScanUiChecks checks={report.checks} />
            <ScanUiMarket report={report} />
            <ScanUiTrades report={report} />
            <ScanUiHolders report={report} />
            <ScanUiPools report={report} />
            <CoingeckoAttribution />
            <ScanFeatureBuy report={report} />
          </>
        ) : (
          <CoingeckoAttribution />
        )}
      </ScrollView>
    </AppView>
  )
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', flex: 1, gap: 14, justifyContent: 'center', padding: 28 },
  content: { gap: 14, padding: 16, paddingBottom: 48 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  logo: { borderRadius: 24, height: 48, width: 48 },
  logoFallback: { alignItems: 'center', backgroundColor: '#7b8794', justifyContent: 'center' },
  muted: { fontSize: 14, lineHeight: 20, opacity: 0.7, textAlign: 'center' },
  price: { fontSize: 18, fontWeight: '800' },
})
