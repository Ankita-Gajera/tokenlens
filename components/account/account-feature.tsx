import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import Clipboard from '@react-native-clipboard/clipboard'
import { PublicKey } from '@solana/web3.js'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { router } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, RefreshControl, StyleSheet, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { ClusterNetwork } from '@/components/cluster/cluster-network'
import { useCluster } from '@/components/cluster/cluster-provider'
import { useGetBalance, useGetBalanceInvalidate } from '@/components/account/use-get-balance'
import { useGetTokenAccounts, useGetTokenAccountsInvalidate } from '@/components/account/use-get-token-accounts'
import { openReport } from '@/components/scan/scan-feature-home'
import { useTokenCards } from '@/components/scan/use-token-cards'
import { WalletUiButtonConnect } from '@/components/solana/wallet-ui-button-connect'
import { cardSurface, useStyles, useTheme } from '@/components/theme/theme-provider'
import { Rise } from '@/components/ui/rise'
import { Screen } from '@/components/ui/screen'
import { TokenLogo } from '@/components/ui/token-logo'
import type { ThemeColors } from '@/constants/theme'
import { SOL_MINT } from '@/constants/tokens'
import { formatUsd } from '@/lib/format'
import { ellipsify } from '@/utils/ellipsify'
import { lamportsToSol } from '@/utils/lamports-to-sol'
import { showToast } from '@/utils/show-toast'
import { toPublicKey } from '@/utils/to-public-key'

function Action({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof MaterialIcons.glyphMap
  label: string
  onPress: () => void
}) {
  const styles = useStyles(makeStyles)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.action, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}
    >
      <View style={styles.actionIcon}>
        <MaterialIcons name={icon} size={22} color="#FFFFFF" />
      </View>
      <AppText style={styles.actionLabel}>{label}</AppText>
    </Pressable>
  )
}

function Connected({ address }: { address: PublicKey }) {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const { selectedCluster, getExplorerUrl } = useCluster()
  const onMainnet = selectedCluster.network === ClusterNetwork.Mainnet
  const balance = useGetBalance({ address })
  const tokens = useGetTokenAccounts({ address })
  const invalidateBalance = useGetBalanceInvalidate({ address })
  const invalidateTokens = useGetTokenAccountsInvalidate({ address })
  const [refreshing, setRefreshing] = useState(false)
  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    await Promise.all([invalidateBalance(), invalidateTokens()])
    setRefreshing(false)
  }, [invalidateBalance, invalidateTokens])

  // Keep only accounts that hold something, biggest first, and look their logos up by mint.
  const held = (tokens.data ?? [])
    .map((item) => {
      const info = item.account.data.parsed.info
      return { mint: info.mint as string, amount: Number(info.tokenAmount?.uiAmount ?? 0) }
    })
    .filter((item) => item.amount > 0)
  const cards = useTokenCards([SOL_MINT, ...held.map((item) => item.mint)].slice(0, 12), onMainnet)
  const sol = balance.data === undefined ? null : Number(lamportsToSol(balance.data))
  const solPrice = cards[SOL_MINT]?.priceUsd ?? null

  return (
    <Screen
      label="Wallet"
      title="Your balance"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void onRefresh()}
          tintColor={c.primary}
          colors={[c.primary]}
        />
      }
    >
      <Rise>
        <View style={styles.hero}>
          <View style={styles.heroGlow} />
          <View style={styles.heroTop}>
            <AppText style={styles.heroLabel}>
              {selectedCluster.name} · {ellipsify(address.toString(), 4)}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Copy wallet address"
              hitSlop={8}
              onPress={() => {
                Clipboard.setString(address.toString())
                showToast('Address copied')
              }}
              style={styles.copy}
            >
              <AppText style={styles.copyText}>Copy</AppText>
            </Pressable>
          </View>
          {sol === null ? (
            balance.isError ? (
              <AppText style={styles.heroError}>Unable to load balance</AppText>
            ) : (
              <ActivityIndicator color="#FFFFFF" style={{ alignSelf: 'flex-start', height: 48 }} />
            )
          ) : (
            <AppText style={styles.balance}>{sol.toLocaleString('en-US', { maximumFractionDigits: 4 })} SOL</AppText>
          )}
          <AppText style={styles.heroSub}>
            {balance.isError && sol !== null
              ? 'Refresh failed. Showing the last known balance.'
              : sol !== null && solPrice !== null
                ? `≈ ${formatUsd(sol * solPrice)}`
                : onMainnet
                  ? ' '
                  : 'Test network: these funds have no value.'}
          </AppText>
          <View style={styles.actions}>
            <Action icon="south" label="Receive" onPress={() => router.navigate('/(tabs)/account/receive')} />
            <Action icon="north" label="Send" onPress={() => router.navigate('/(tabs)/account/send')} />
            {onMainnet ? (
              <Action
                icon="open-in-new"
                label="Explorer"
                onPress={() => void Linking.openURL(getExplorerUrl(`account/${address.toString()}`)).catch(() => {})}
              />
            ) : (
              <Action icon="water-drop" label="Airdrop" onPress={() => router.navigate('/(tabs)/account/airdrop')} />
            )}
          </View>
        </View>
      </Rise>

      <View style={{ gap: 12 }}>
        <AppText style={styles.section}>Tokens</AppText>
        {tokens.isLoading ? (
          <ActivityIndicator color={c.primary} />
        ) : tokens.isError ? (
          <AppText style={[styles.rowSub, { color: c.badFg }]}>Could not load tokens. Pull down to try again.</AppText>
        ) : held.length === 0 ? (
          <View style={[cardSurface(c), styles.empty]}>
            <AppText style={styles.rowTitle}>No tokens yet</AppText>
            <AppText style={styles.rowSub}>Tokens this wallet holds will be listed here.</AppText>
          </View>
        ) : (
          <View style={[cardSurface(c), styles.list]}>
            {held.map((item, index) => {
              const card = cards[item.mint]
              return (
                <Rise key={item.mint} delay={Math.min(index, 8) * 60}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={!onMainnet}
                    onPress={() => openReport(item.mint)}
                    style={({ pressed }) => [styles.row, pressed ? { backgroundColor: c.primarySoft } : null]}
                  >
                    <TokenLogo uri={card?.imageUrl} symbol={card?.symbol ?? item.mint} size={42} />
                    <View style={{ flex: 1 }}>
                      <AppText style={styles.rowTitle} numberOfLines={1}>
                        {card?.name ?? card?.symbol ?? ellipsify(item.mint, 4)}
                      </AppText>
                      <AppText style={styles.rowSub} numberOfLines={1}>
                        {item.amount.toLocaleString('en-US', { maximumFractionDigits: 4 })} {card?.symbol ?? ''}
                      </AppText>
                    </View>
                    {card?.priceUsd != null ? (
                      <AppText style={styles.value}>{formatUsd(item.amount * card.priceUsd)}</AppText>
                    ) : null}
                  </Pressable>
                </Rise>
              )
            })}
          </View>
        )}
      </View>
    </Screen>
  )
}

export function AccountFeature() {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const { account } = useMobileWallet()
  if (account) return <Connected address={toPublicKey(account.address)} />
  return (
    <View style={styles.center}>
      <View style={styles.emptyIcon}>
        <MaterialIcons name="account-balance-wallet" size={32} color={c.primaryInk} />
      </View>
      <AppText style={styles.emptyTitle}>No wallet connected</AppText>
      <AppText style={styles.emptyText}>
        Connect a Solana wallet such as Phantom or Solflare to see your balance and tokens here.
      </AppText>
      <WalletUiButtonConnect label="Connect wallet" />
    </View>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    hero: {
      backgroundColor: c.primary,
      borderCurve: 'continuous',
      borderRadius: 28,
      boxShadow: '0 18px 36px rgba(108,71,255,0.32)',
      overflow: 'hidden',
      padding: 22,
    },
    heroGlow: {
      backgroundColor: 'rgba(255,255,255,0.10)',
      borderRadius: 100,
      height: 200,
      position: 'absolute',
      right: -50,
      top: -60,
      width: 200,
    },
    heroTop: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
    heroLabel: { color: 'rgba(255,255,255,0.88)', fontSize: 13, fontWeight: '700', lineHeight: 18 },
    copy: { backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 15, paddingHorizontal: 12, paddingVertical: 6 },
    copyText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', lineHeight: 18 },
    balance: { color: '#FFFFFF', fontSize: 38, fontWeight: '800', letterSpacing: -1.2, lineHeight: 48, marginTop: 8 },
    heroError: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', lineHeight: 48, marginTop: 8 },
    heroSub: { color: 'rgba(255,255,255,0.88)', fontSize: 14, lineHeight: 20 },
    actions: { flexDirection: 'row', marginTop: 20 },
    action: { alignItems: 'center', flex: 1, gap: 8 },
    actionIcon: {
      alignItems: 'center',
      backgroundColor: 'rgba(255,255,255,0.18)',
      borderRadius: 18,
      height: 52,
      justifyContent: 'center',
      width: 52,
    },
    actionLabel: { color: '#FFFFFF', fontSize: 13, fontWeight: '700', lineHeight: 18 },
    section: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2, lineHeight: 24 },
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
    rowSub: { color: c.mut, fontSize: 13, lineHeight: 18 },
    value: { fontSize: 15, fontWeight: '800', lineHeight: 21 },
    empty: { borderRadius: 24, gap: 2, padding: 18 },
    center: { alignItems: 'center', backgroundColor: c.bg, flex: 1, gap: 12, justifyContent: 'center', padding: 32 },
    emptyIcon: {
      alignItems: 'center',
      backgroundColor: c.primarySoft,
      borderRadius: 24,
      height: 72,
      justifyContent: 'center',
      width: 72,
    },
    emptyTitle: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3, lineHeight: 26 },
    emptyText: { color: c.mut, fontSize: 15, lineHeight: 22, marginBottom: 6, textAlign: 'center' },
  })
