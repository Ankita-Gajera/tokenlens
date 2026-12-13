import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import * as Haptics from 'expo-haptics'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Animated, Easing, Linking, Modal, Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { AppButton } from '@/components/app-button'
import { WalletUiButtonConnect } from '@/components/solana/wallet-ui-button-connect'
import { AppText } from '@/components/app-text'
import { useCluster } from '@/components/cluster/cluster-provider'
import { ClusterNetwork } from '@/components/cluster/cluster-network'
import { useStyles, useTheme } from '@/components/theme/theme-provider'
import { Segmented } from '@/components/ui/segmented'
import { TokenLogo } from '@/components/ui/token-logo'
import type { ThemeColors } from '@/constants/theme'
import type { ScanReport } from '@/lib/api'
import { formatTokenAmount } from '@/lib/format'
import { formatError } from '@/utils/format-error'
import { useBuyToken, useSwapQuote } from './use-buy-token'
import { PAY_TOKENS, type PayToken, SKR_MINT } from '@/constants/tokens'

const PAY_OPTIONS = [
  { value: 'SOL', label: 'Pay with SOL' },
  { value: 'SKR', label: 'Pay with SKR' },
] as const

/** The buy flow, as a sheet that slides up over the report. */
export function ScanFeatureBuy({
  report,
  visible,
  onClose,
}: {
  report: ScanReport
  visible: boolean
  onClose: () => void
}) {
  const { c, reduceMotion } = useTheme()
  const styles = useStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const [slide] = useState(() => new Animated.Value(0))

  useEffect(() => {
    if (!visible) return
    slide.setValue(reduceMotion ? 1 : 0)
    if (reduceMotion) return
    Animated.timing(slide, {
      toValue: 1,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start()
  }, [reduceMotion, slide, visible])

  const symbol = report.symbol ? `$${report.symbol}` : 'this token'
  return (
    <Modal animationType="fade" onRequestClose={onClose} statusBarTranslucent transparent visible={visible}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityLabel="Close"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]}
        />
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 12) + 12 },
            { transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [420, 0] }) }] },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.head}>
            <TokenLogo uri={report.imageUrl} symbol={report.symbol} size={40} />
            <View style={{ flex: 1 }}>
              <AppText style={styles.title}>Buy {symbol}</AppText>
              <AppText style={styles.note}>Best route by Jupiter</AppText>
            </View>
            <Pressable accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={styles.close}>
              <MaterialIcons name="close" size={20} color={c.mut} />
            </Pressable>
          </View>
          <BuyBody report={report} symbol={symbol} />
        </Animated.View>
      </View>
    </Modal>
  )
}

function BuyBody({ report, symbol }: { report: ScanReport; symbol: string }) {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const { account } = useMobileWallet()
  const { selectedCluster, getExplorerUrl } = useCluster()
  const canPaySkr = report.address !== SKR_MINT
  const [pay, setPay] = useState<PayToken>('SOL')
  const [amount, setAmount] = useState(PAY_TOKENS.SOL.presets[0])
  const presets = PAY_TOKENS[pay].presets
  const [acknowledged, setAcknowledged] = useState(false)

  const onMainnet = selectedCluster.network === ClusterNetwork.Mainnet
  const highRisk = report.verdict.level === 'high'

  const quote = useSwapQuote({ mint: report.address, amount, pay, enabled: onMainnet })
  const buy = useBuyToken({ mint: report.address })

  if (!onMainnet) {
    return (
      <AppText style={styles.body}>
        Market data and swaps are on Solana mainnet. Switch the network to Mainnet in Settings to buy {symbol}.
      </AppText>
    )
  }

  if (!account) {
    return (
      <View style={{ gap: 16 }}>
        <AppText style={styles.body}>
          Scanning is free and needs no wallet. To buy {symbol}, connect a Solana wallet such as Phantom or Solflare.
        </AppText>
        <View style={{ alignItems: 'center' }}>
          <WalletUiButtonConnect label="Connect wallet to buy" />
        </View>
      </View>
    )
  }

  if (buy.isSuccess) {
    return (
      <View style={{ gap: 12 }}>
        <View style={styles.row}>
          <MaterialIcons name="check-circle" size={26} color={c.ok} />
          <AppText style={[styles.strong, { flex: 1 }]}>
            Bought {formatTokenAmount(buy.data.outAmount, report.decimals)} {report.symbol ?? ''}
          </AppText>
        </View>
        <AppButton
          variant="tinted"
          onPress={() => void Linking.openURL(getExplorerUrl(`tx/${buy.data.signature}`)).catch(() => {})}
        >
          View transaction
        </AppButton>
        <AppButton variant="plain" onPress={() => buy.reset()}>
          Buy more
        </AppButton>
      </View>
    )
  }

  const impact = quote.data?.priceImpactPct ?? null
  const badImpact = impact !== null && Math.abs(impact) >= 5
  const canBuy = Boolean(account) && quote.isSuccess && !buy.isPending && (!highRisk || acknowledged)

  return (
    <View style={{ gap: 12 }}>
      {canPaySkr ? (
        <Segmented
          options={PAY_OPTIONS}
          value={pay}
          disabled={buy.isPending}
          height={40}
          onChange={(token) => {
            setPay(token)
            setAmount(PAY_TOKENS[token].presets[0])
          }}
        />
      ) : null}
      <View style={styles.presets} accessibilityRole="radiogroup">
        {presets.map((value) => {
          const selected = value === amount
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              disabled={buy.isPending}
              onPress={() => setAmount(value)}
              style={[
                styles.preset,
                { backgroundColor: selected ? c.primarySoft : c.card, borderColor: selected ? c.primary : c.line },
              ]}
            >
              <AppText style={[styles.strong, selected ? { color: c.primaryInk } : null]}>
                {value.toLocaleString('en-US')}
              </AppText>
              <AppText style={styles.unit}>{pay}</AppText>
            </Pressable>
          )
        })}
      </View>

      <View style={styles.quote}>
        {quote.isPending ? (
          <ActivityIndicator color={c.primary} />
        ) : quote.isError ? (
          <AppText style={[styles.note, { color: c.badFg }]}>{formatError(quote.error)}</AppText>
        ) : (
          <>
            <View style={styles.quoteLine}>
              <AppText style={styles.body}>You receive about</AppText>
              <AppText style={styles.strong}>
                {formatTokenAmount(quote.data.outAmount, report.decimals)} {report.symbol ?? ''}
              </AppText>
            </View>
            <AppText style={[styles.note, badImpact ? { color: c.badFg } : null]}>
              Price impact {impact === null ? '–' : `${Math.abs(impact).toFixed(2)}%`}
              {quote.data.slippageBps !== null ? ` · max slippage ${(quote.data.slippageBps / 100).toFixed(2)}%` : ''}
              {quote.data.routeLabels.length ? ` · via ${quote.data.routeLabels.slice(0, 2).join(', ')}` : ''}
            </AppText>
            {badImpact ? (
              <AppText style={[styles.note, { color: c.badFg }]}>
                Your own buy moves the price by {Math.abs(impact!).toFixed(1)}%. The pool is too small for this amount.
              </AppText>
            ) : null}
          </>
        )}
      </View>

      {highRisk ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: acknowledged }}
          onPress={() => setAcknowledged((value) => !value)}
          style={styles.row}
        >
          <MaterialIcons name={acknowledged ? 'check-box' : 'check-box-outline-blank'} size={24} color={c.badFg} />
          <AppText style={[styles.note, { color: c.ink, flex: 1 }]}>
            I have read the red flags above and understand I could lose everything I put in.
          </AppText>
        </Pressable>
      ) : null}

      {buy.isError ? <AppText style={[styles.note, { color: c.badFg }]}>{formatError(buy.error)}</AppText> : null}

      <AppButton
        variant="filled"
        color={highRisk ? c.bad : undefined}
        disabled={!canBuy}
        onPress={() => {
          buy.mutate(
            { amount, pay },
            {
              onSuccess: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
              onError: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
            },
          )
        }}
      >
        {buy.isPending ? 'Waiting for wallet…' : `Buy with ${amount.toLocaleString('en-US')} ${pay}`}
      </AppButton>
      <AppText style={[styles.note, { textAlign: 'center' }]}>
        {buy.isPending
          ? 'If your wallet stays open after you approve, switch back to TokenLens to finish.'
          : 'Your wallet asks you to approve the swap. Not financial advice.'}
      </AppText>
    </View>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    sheet: {
      backgroundColor: c.card,
      borderColor: c.line,
      borderTopLeftRadius: 30,
      borderTopRightRadius: 30,
      borderWidth: c.cardBorderWidth,
      boxShadow: '0 -14px 44px rgba(40,26,110,0.20)',
      gap: 16,
      paddingHorizontal: 20,
      paddingTop: 10,
    },
    handle: { alignSelf: 'center', backgroundColor: c.line, borderRadius: 3, height: 5, width: 40 },
    head: { alignItems: 'center', flexDirection: 'row', gap: 12 },
    close: {
      alignItems: 'center',
      backgroundColor: c.fill,
      borderRadius: 18,
      height: 36,
      justifyContent: 'center',
      width: 36,
    },
    title: { fontSize: 18, fontWeight: '800', letterSpacing: -0.2, lineHeight: 24 },
    row: { alignItems: 'center', flexDirection: 'row', gap: 10 },
    presets: { flexDirection: 'row', gap: 8 },
    preset: {
      alignItems: 'center',
      borderCurve: 'continuous',
      borderRadius: 18,
      borderWidth: 2,
      flex: 1,
      justifyContent: 'center',
      minHeight: 62,
    },
    quote: { backgroundColor: c.bg, borderRadius: 18, gap: 6, justifyContent: 'center', minHeight: 72, padding: 14 },
    quoteLine: { alignItems: 'center', flexDirection: 'row', gap: 12, justifyContent: 'space-between' },
    strong: { fontSize: 16, fontWeight: '800', lineHeight: 22 },
    unit: { color: c.mut, fontSize: 12, fontWeight: '600', lineHeight: 16 },
    body: { color: c.mut, fontSize: 15, lineHeight: 22 },
    note: { color: c.mut, fontSize: 13, lineHeight: 18 },
  })
