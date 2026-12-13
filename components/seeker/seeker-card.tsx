import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { Platform, StyleSheet, View } from 'react-native'
import { AppButton } from '@/components/app-button'
import { AppText } from '@/components/app-text'
import { ScanUiCard } from '@/components/scan/scan-ui-card'
import { useStyles, useTheme } from '@/components/theme/theme-provider'
import type { ThemeColors } from '@/constants/theme'
import { formatWalletError } from '@/utils/format-error'
import { seekerReasonText, useSeekerStatus, useVerifySeeker } from './use-seeker'

/** Only a hint for the copy: the model name can be spoofed, so access is never based on it. */
const looksLikeSeeker = Platform.OS === 'android' && (Platform.constants as { Model?: string }).Model === 'Seeker'

export function SeekerCard() {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const { account } = useMobileWallet()
  const address = account?.address.toString()
  const status = useSeekerStatus(address)
  const verify = useVerifySeeker()
  const verified = status.data?.verified === true

  return (
    <ScanUiCard title="Seeker" style={{ gap: 14 }}>
      <View style={styles.row}>
        <View style={[styles.icon, verified ? { backgroundColor: c.okBg } : null]}>
          <MaterialIcons
            name={verified ? 'verified' : 'verified-user'}
            size={22}
            color={verified ? c.okFg : c.primaryInk}
          />
        </View>
        <View style={{ flex: 1 }}>
          <AppText style={styles.strong}>{verified ? 'Seeker verified' : 'Seeker Genesis Token'}</AppText>
          <AppText style={styles.note}>
            {verified
              ? 'This wallet holds a Seeker Genesis Token. Wallet X-ray fully checks 25 of its tokens instead of 10.'
              : `${looksLikeSeeker ? 'Using a Seeker? ' : ''}Verify your wallet to unlock a deeper Wallet X-ray: 25 tokens fully checked instead of 10. Your wallet signs a message; nothing is sent or spent.`}
          </AppText>
        </View>
      </View>
      {!account ? (
        <AppText style={styles.note}>Connect a wallet to verify.</AppText>
      ) : (
        <AppButton variant={verified ? 'plain' : 'outline'} disabled={verify.isPending} onPress={() => verify.mutate()}>
          {verify.isPending ? 'Waiting for wallet…' : verified ? 'Verify again' : 'Verify Seeker Genesis Token'}
        </AppButton>
      )}
      {verify.isSuccess && !verify.data.verified ? (
        <AppText style={[styles.note, { color: c.warnFg, fontWeight: '600' }]}>
          {seekerReasonText[verify.data.reason] ?? 'Verification failed.'}
        </AppText>
      ) : null}
      {verify.isPending ? (
        <AppText style={styles.note}>
          If your wallet stays open after you approve, switch back to TokenLens to finish.
        </AppText>
      ) : null}
      {verify.isError ? (
        <AppText style={[styles.note, { color: c.badFg }]}>{formatWalletError(verify.error)}</AppText>
      ) : null}
    </ScanUiCard>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    row: { alignItems: 'flex-start', flexDirection: 'row', gap: 12 },
    icon: {
      alignItems: 'center',
      backgroundColor: c.primarySoft,
      borderRadius: 15,
      height: 44,
      justifyContent: 'center',
      width: 44,
    },
    strong: { fontSize: 16, fontWeight: '800', lineHeight: 22 },
    note: { color: c.mut, fontSize: 13, lineHeight: 19 },
  })
