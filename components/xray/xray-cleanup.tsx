import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { useStyles, useTheme } from '@/components/theme/theme-provider'
import type { ThemeColors } from '@/constants/theme'
import { toPublicKey } from '@/utils/to-public-key'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, View } from 'react-native'
import { AppButton } from '@/components/app-button'
import { AppText } from '@/components/app-text'
import { ClusterNetwork } from '@/components/cluster/cluster-network'
import { useCluster } from '@/components/cluster/cluster-provider'
import { ScanUiCard } from '@/components/scan/scan-ui-card'
import { api, type CleanupCandidate, type TxStatus, withServerRetry } from '@/lib/api'
import { buildCleanupTransactions, MAX_ACCOUNTS_PER_RUN } from '@/lib/cleanup-tx'
import { ellipsify } from '@/utils/ellipsify'
import { formatWalletError } from '@/utils/format-error'

const sol = (lamports: number) => `${(lamports / 1e9).toFixed(4)} SOL`
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Ask the wallet before anything irreversible happens. Resolves true only if the user agrees. */
function confirmCleanup(selected: CleanupCandidate[]) {
  const burns = selected.filter((c) => c.kind === 'no_market').length
  const lamports = selected.reduce((sum, c) => sum + c.lamports, 0)
  const lines = [
    `Close ${selected.length} token account${selected.length === 1 ? '' : 's'} and get back about ${sol(lamports)}.`,
    burns > 0
      ? `${burns} token${burns === 1 ? '' : 's'} with no market will be burned first. This cannot be undone. Make sure none of them is an LP, staking or vault token: those hold real funds.`
      : null,
    'Your wallet will ask you to approve.',
  ].filter(Boolean)
  return new Promise<boolean>((resolve) =>
    Alert.alert('Clean up wallet?', lines.join('\n\n'), [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Continue', style: 'destructive', onPress: () => resolve(true) },
    ]),
  )
}

/**
 * Close empty token accounts and burn spam tokens that have no market, returning the rent to
 * the owner. Only offered for the connected wallet; transactions are signed and sent by the
 * wallet through Mobile Wallet Adapter.
 */
export function XrayCleanup({ address, onDone }: { address: string; onDone: () => void }) {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const { account, signAndSendTransactions } = useMobileWallet()
  const { selectedCluster, getExplorerUrl } = useCluster()
  const [requested, setRequested] = useState(false)
  const [selected, setSelected] = useState<Set<string> | null>(null)

  const isOwner = account?.address.toString() === address
  const onMainnet = selectedCluster.network === ClusterNetwork.Mainnet
  const find = useQuery({
    queryKey: ['cleanup', address],
    queryFn: () => api.cleanup(address),
    enabled: requested && isOwner,
    staleTime: 0,
    retry: 1,
  })
  const candidates = find.data?.candidates ?? []
  // Empty accounts are pre-selected; spam tokens must be ticked one by one because burning is final.
  const chosen = selected ?? new Set(candidates.filter((c) => c.kind === 'empty').map((c) => c.pubkey))

  const run = useMutation({
    mutationFn: async (picked: CleanupCandidate[]) => {
      if (!account) throw new Error('Connect your wallet first.')
      const { blockhash, minContextSlot } = await withServerRetry(() => api.blockhash())
      const batches = buildCleanupTransactions(toPublicKey(account.address), picked, blockhash)
      const signatures = await signAndSendTransactions(
        batches.map((b) => b.transaction),
        minContextSlot,
      )
      let statuses: TxStatus[] = signatures.map((signature) => ({ signature, status: 'pending', error: null }))
      for (let attempt = 0; attempt < 20 && statuses.some((s) => s.status === 'pending'); attempt++) {
        await wait(2000)
        statuses = (await api.txStatus(signatures).catch(() => ({ statuses }))).statuses
      }
      const confirmed = batches.filter((_, i) => statuses[i]?.status === 'confirmed')
      return {
        statuses,
        closed: confirmed.reduce((n, b) => n + b.accounts.length, 0),
        lamports: confirmed.reduce((n, b) => n + b.accounts.reduce((sum, a) => sum + a.lamports, 0), 0),
      }
    },
    onSuccess: (result) => {
      void Haptics.notificationAsync(
        result.closed > 0 ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error,
      )
      onDone()
    },
  })

  if (!isOwner) return null

  function toggle(pubkey: string) {
    const next = new Set(chosen)
    if (next.has(pubkey)) next.delete(pubkey)
    else next.add(pubkey)
    setSelected(next)
  }
  const empties = candidates.filter((c) => c.kind === 'empty')
  const spam = candidates.filter((c) => c.kind === 'no_market')
  const picked = candidates.filter((c) => chosen.has(c.pubkey)).slice(0, MAX_ACCOUNTS_PER_RUN)
  const pickedLamports = picked.reduce((sum, c) => sum + c.lamports, 0)

  return (
    <ScanUiCard title="Clean up this wallet">
      {!onMainnet ? (
        <AppText style={styles.note}>Switch the network to Mainnet in Settings to clean up this wallet.</AppText>
      ) : run.isSuccess ? (
        <View style={{ gap: 8 }}>
          <View style={styles.row}>
            <MaterialIcons
              name={run.data.closed > 0 ? 'check-circle' : 'error'}
              size={24}
              color={run.data.closed > 0 ? c.ok : c.bad}
            />
            <AppText style={[styles.strong, { flex: 1 }]}>
              {run.data.closed > 0
                ? `Closed ${run.data.closed} account${run.data.closed === 1 ? '' : 's'}. About ${sol(run.data.lamports)} is back in your wallet.`
                : 'Nothing was closed.'}
            </AppText>
          </View>
          {run.data.statuses.map((s, i) => (
            <Pressable
              key={s.signature}
              accessibilityRole="link"
              onPress={() => void Linking.openURL(getExplorerUrl(`tx/${s.signature}`)).catch(() => {})}
              style={styles.row}
            >
              <AppText style={[styles.note, { flex: 1 }]}>
                Transaction {i + 1}:{' '}
                {s.status === 'confirmed' ? 'confirmed' : s.status === 'failed' ? 'failed' : 'still pending'}
              </AppText>
              <MaterialIcons name="open-in-new" size={18} color={c.mut} />
            </Pressable>
          ))}
          <AppButton
            variant="plain"
            onPress={() => {
              run.reset()
              setSelected(null)
              void find.refetch()
            }}
          >
            Check again
          </AppButton>
        </View>
      ) : !requested ? (
        <View style={{ gap: 10 }}>
          <AppText style={styles.note}>
            Find empty token accounts and spam tokens with no market. Closing them removes the clutter and returns the
            rent (about 0.002 SOL each) to your wallet.
          </AppText>
          <AppButton variant="tinted" onPress={() => setRequested(true)}>
            Find clutter
          </AppButton>
        </View>
      ) : find.isPending ? (
        <ActivityIndicator color={c.primary} />
      ) : find.isError ? (
        <View style={{ gap: 8 }}>
          <AppText style={[styles.note, { color: c.badFg }]}>{formatWalletError(find.error)}</AppText>
          <AppButton variant="plain" onPress={() => void find.refetch()}>
            Try again
          </AppButton>
        </View>
      ) : candidates.length === 0 ? (
        <AppText style={styles.note}>
          Nothing to clean up. This wallet has no empty token accounts
          {find.data.pricingUnavailable ? '.' : ' and no spam tokens.'}
        </AppText>
      ) : (
        <View style={{ gap: 6 }}>
          {empties.length > 0 ? (
            <CheckRow
              checked={empties.every((c) => chosen.has(c.pubkey))}
              title={`${empties.length} empty token account${empties.length === 1 ? '' : 's'}`}
              detail={`Safe to close: they hold nothing. Returns ${sol(empties.reduce((s, c) => s + c.lamports, 0))}.`}
              onPress={() => {
                const all = empties.every((c) => chosen.has(c.pubkey))
                const next = new Set(chosen)
                for (const c of empties) {
                  if (all) next.delete(c.pubkey)
                  else next.add(c.pubkey)
                }
                setSelected(next)
              }}
            />
          ) : null}
          {spam.length > 0 ? (
            <AppText style={[styles.note, { marginTop: 6 }]}>
              Tokens Coingecko has no market for, usually spam airdrops. LP, staking and vault receipt tokens can also
              have no market while still holding real funds, so only tick tokens you recognise as spam:
            </AppText>
          ) : null}
          {spam.map((c) => (
            <CheckRow
              key={c.pubkey}
              checked={chosen.has(c.pubkey)}
              title={`${c.uiAmount.toLocaleString('en-US', { maximumFractionDigits: 4 })} of ${ellipsify(c.mint, 4)}`}
              detail="No market found. Burned forever, then the account is closed."
              onPress={() => toggle(c.pubkey)}
            />
          ))}
          {find.data.moreAvailable ? (
            <AppText style={styles.note}>There is more to clean. Run it again after this batch.</AppText>
          ) : null}
          {run.isError ? (
            <AppText style={[styles.note, { color: c.badFg }]}>{formatWalletError(run.error)}</AppText>
          ) : null}
          <AppButton
            variant="filled"
            disabled={picked.length === 0 || run.isPending}
            style={{ marginTop: 6 }}
            onPress={() => {
              void confirmCleanup(picked).then((ok) => {
                if (ok) run.mutate(picked)
              })
            }}
          >
            {run.isPending
              ? 'Waiting for wallet and Solana…'
              : `Close ${picked.length} account${picked.length === 1 ? '' : 's'} · get back ${sol(pickedLamports)}`}
          </AppButton>
        </View>
      )}
    </ScanUiCard>
  )
}

function CheckRow({
  checked,
  title,
  detail,
  onPress,
}: {
  checked: boolean
  title: string
  detail: string
  onPress: () => void
}) {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onPress} style={styles.row}>
      <MaterialIcons
        name={checked ? 'check-box' : 'check-box-outline-blank'}
        size={24}
        color={checked ? c.primary : c.mut}
      />
      <View style={{ flex: 1 }}>
        <AppText style={styles.strong}>{title}</AppText>
        <AppText style={styles.note}>{detail}</AppText>
      </View>
    </Pressable>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    row: { alignItems: 'center', flexDirection: 'row', gap: 10, minHeight: 48 },
    strong: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
    note: { color: c.mut, fontSize: 13, lineHeight: 19 },
  })
