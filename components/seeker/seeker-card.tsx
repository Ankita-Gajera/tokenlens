import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { Platform, StyleSheet, View } from 'react-native'
import { AppButton } from '@/components/app-button'
import { AppText } from '@/components/app-text'
import { ScanUiCard } from '@/components/scan/scan-ui-card'
import { RiskColors } from '@/constants/risk'
import { formatWalletError } from '@/utils/format-error'
import { seekerReasonText, useSeekerStatus, useVerifySeeker } from './use-seeker'

/** Only a hint for the copy: the model name can be spoofed, so access is never based on it. */
const looksLikeSeeker = Platform.OS === 'android' && (Platform.constants as { Model?: string }).Model === 'Seeker'

export function SeekerCard() {
  const { account } = useMobileWallet()
  const address = account?.address.toString()
  const status = useSeekerStatus(address)
  const verify = useVerifySeeker()
  const verified = status.data?.verified === true

  return (
    <ScanUiCard title="Seeker">
      {verified ? (
        <View style={styles.row}>
          <MaterialIcons name="verified" size={26} color="#2f7fd8" />
          <View style={{ flex: 1 }}>
            <AppText style={styles.strong}>Seeker verified</AppText>
            <AppText style={styles.note}>
              This wallet holds a Seeker Genesis Token. Wallet X-ray fully checks 25 of its tokens instead of 10.
            </AppText>
          </View>
        </View>
      ) : (
        <AppText style={styles.note}>
          {looksLikeSeeker ? 'Using a Seeker? ' : ''}Verify that your wallet holds the Seeker Genesis Token to unlock a
          deeper Wallet X-ray (25 tokens fully checked instead of 10). Your wallet signs a sign-in message; nothing is
          sent or spent.
        </AppText>
      )}
      {!account ? (
        <AppText style={styles.note}>Connect a wallet to verify.</AppText>
      ) : (
        <AppButton variant={verified ? 'plain' : 'tinted'} disabled={verify.isPending} onPress={() => verify.mutate()}>
          {verify.isPending ? 'Waiting for wallet…' : verified ? 'Verify again' : 'Verify Seeker Genesis Token'}
        </AppButton>
      )}
      {verify.isSuccess && !verify.data.verified ? (
        <AppText style={[styles.note, { color: RiskColors.warn, opacity: 1 }]}>
          {seekerReasonText[verify.data.reason] ?? 'Verification failed.'}
        </AppText>
      ) : null}
      {verify.isError ? (
        <AppText style={[styles.note, { color: RiskColors.danger, opacity: 1 }]}>
          {formatWalletError(verify.error)}
        </AppText>
      ) : null}
    </ScanUiCard>
  )
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  strong: { fontSize: 16, fontWeight: '700', lineHeight: 22 },
  note: { fontSize: 13.5, lineHeight: 19, opacity: 0.75 },
})
