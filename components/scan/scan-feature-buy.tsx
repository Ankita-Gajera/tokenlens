import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { AppButton } from '@/components/app-button'
import { WalletUiButtonConnect } from '@/components/solana/wallet-ui-button-connect'
import { AppText } from '@/components/app-text'
import { useCluster } from '@/components/cluster/cluster-provider'
import { ClusterNetwork } from '@/components/cluster/cluster-network'
import { RiskColors, verdictColor } from '@/constants/risk'
import { useThemeColor } from '@/hooks/use-theme-color'
import type { ScanReport } from '@/lib/api'
import { formatTokenAmount } from '@/lib/format'
import { formatError } from '@/utils/format-error'
import { ScanUiCard } from './scan-ui-card'
import { useBuyToken, useSwapQuote } from './use-buy-token'

const PRESETS = [0.01, 0.05, 0.1, 0.5]

export function ScanFeatureBuy({ report }: { report: ScanReport }) {
  const { account } = useMobileWallet()
  const { selectedCluster, getExplorerUrl } = useCluster()
  const [sol, setSol] = useState(PRESETS[0])
  const [acknowledged, setAcknowledged] = useState(false)
  const textColor = useThemeColor({}, 'text')
  const borderColor = useThemeColor({}, 'border')

  const onMainnet = selectedCluster.network === ClusterNetwork.Mainnet
  const highRisk = report.verdict.level === 'high'
  const symbol = report.symbol ? `$${report.symbol}` : 'this token'

  const quote = useSwapQuote({ mint: report.address, sol, enabled: onMainnet })
  const buy = useBuyToken({ mint: report.address })

  if (!onMainnet) {
    return (
      <ScanUiCard title="Buy">
        <AppText style={styles.note}>
          Market data and swaps are on Solana mainnet. Switch the cluster to Mainnet in Settings to buy {symbol}.
        </AppText>
      </ScanUiCard>
    )
  }

  if (!account) {
    return (
      <ScanUiCard title={`Buy ${symbol}`}>
        <AppText style={styles.note}>
          Scanning is free and needs no wallet. To buy {symbol}, connect a Solana wallet such as Phantom or Solflare.
        </AppText>
        <View style={{ alignItems: 'center' }}>
          <WalletUiButtonConnect label="Connect wallet to buy" />
        </View>
      </ScanUiCard>
    )
  }

  if (buy.isSuccess) {
    return (
      <ScanUiCard title="Buy">
        <View style={styles.row}>
          <MaterialIcons name="check-circle" size={26} color={RiskColors.ok} />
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
      </ScanUiCard>
    )
  }

  const impact = quote.data?.priceImpactPct ?? null
  const badImpact = impact !== null && Math.abs(impact) >= 5
  const canBuy = Boolean(account) && quote.isSuccess && !buy.isPending && (!highRisk || acknowledged)

  return (
    <ScanUiCard title={`Buy ${symbol}`}>
      <View style={styles.presets}>
        {PRESETS.map((value) => {
          const selected = value === sol
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              disabled={buy.isPending}
              onPress={() => setSol(value)}
              style={[
                styles.preset,
                { borderColor: selected ? textColor : borderColor, borderWidth: selected ? 2 : 1 },
              ]}
            >
              <AppText style={styles.strong}>{value}</AppText>
              <AppText style={styles.note}>SOL</AppText>
            </Pressable>
          )
        })}
      </View>

      <View style={styles.quote}>
        {quote.isPending ? (
          <ActivityIndicator />
        ) : quote.isError ? (
          <AppText style={[styles.note, { color: RiskColors.danger }]}>{formatError(quote.error)}</AppText>
        ) : (
          <>
            <AppText style={styles.note}>You receive about</AppText>
            <AppText style={styles.amount}>
              {formatTokenAmount(quote.data.outAmount, report.decimals)} {report.symbol ?? ''}
            </AppText>
            <AppText style={[styles.note, badImpact ? { color: RiskColors.danger, opacity: 1 } : null]}>
              Price impact {impact === null ? '–' : `${Math.abs(impact).toFixed(2)}%`}
              {quote.data.slippageBps !== null ? ` · max slippage ${(quote.data.slippageBps / 100).toFixed(2)}%` : ''}
              {quote.data.routeLabels.length ? ` · via ${quote.data.routeLabels.slice(0, 2).join(', ')}` : ''}
            </AppText>
            {badImpact ? (
              <AppText style={[styles.note, { color: RiskColors.danger, opacity: 1 }]}>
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
          <MaterialIcons
            name={acknowledged ? 'check-box' : 'check-box-outline-blank'}
            size={24}
            color={verdictColor('high')}
          />
          <AppText style={[styles.note, { flex: 1, opacity: 1 }]}>
            I have read the red flags above and understand I could lose everything I put in.
          </AppText>
        </Pressable>
      ) : null}

      {buy.isError ? (
        <AppText style={[styles.note, { color: RiskColors.danger, opacity: 1 }]}>{formatError(buy.error)}</AppText>
      ) : null}

      <AppButton
        variant="filled"
        color={highRisk ? RiskColors.danger : undefined}
        disabled={!canBuy}
        style={{ opacity: canBuy ? 1 : 0.4 }}
        onPress={() => {
          buy.mutate(
            { sol },
            {
              onSuccess: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
              onError: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
            },
          )
        }}
      >
        {buy.isPending ? 'Waiting for wallet…' : `Buy with ${sol} SOL`}
      </AppButton>
      <AppText style={[styles.note, { textAlign: 'center' }]}>
        Your wallet asks you to approve the swap. Routed by Jupiter. Not financial advice.
      </AppText>
    </ScanUiCard>
  )
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  presets: { flexDirection: 'row', gap: 8 },
  preset: {
    alignItems: 'center',
    borderRadius: 12,
    flex: 1,
    minHeight: 56,
    justifyContent: 'center',
    paddingVertical: 8,
  },
  quote: { gap: 2, justifyContent: 'center', minHeight: 76 },
  amount: { fontSize: 24, fontWeight: '800', lineHeight: 30 },
  strong: { fontSize: 16, fontWeight: '700', lineHeight: 22 },
  note: { fontSize: 13, lineHeight: 18, opacity: 0.7 },
})
