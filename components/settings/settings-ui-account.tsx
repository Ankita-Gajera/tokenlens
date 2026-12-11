import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { AppText } from '@/components/app-text'
import { WalletAvatar } from '@/components/solana/wallet-pill'
import { WalletUiButtonConnect } from '@/components/solana/wallet-ui-button-connect'
import { cardSurface, useStyles, useTheme } from '@/components/theme/theme-provider'
import type { ThemeColors } from '@/constants/theme'
import { ellipsify } from '@/utils/ellipsify'
import { showError } from '@/utils/show-error'

export function SettingsUiAccount() {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const { account, disconnect } = useMobileWallet()
  const [busy, setBusy] = useState(false)

  async function handleDisconnect() {
    if (busy) return
    setBusy(true)
    try {
      await disconnect()
    } catch (error) {
      showError('Could not disconnect wallet', error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={[cardSurface(c), styles.card]}>
      {account ? (
        <WalletAvatar size={48} />
      ) : (
        <View style={styles.icon}>
          <MaterialIcons name="account-balance-wallet" size={22} color={c.mut} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <AppText style={styles.title}>{account ? ellipsify(account.address.toString(), 4) : 'Not connected'}</AppText>
        <AppText style={[styles.note, account ? { color: c.okFg, fontWeight: '600' } : null]}>
          {account ? 'Connected' : 'A wallet is only needed to buy.'}
        </AppText>
      </View>
      {account ? (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void handleDisconnect()}
          style={({ pressed }) => [styles.disconnect, { opacity: busy || pressed ? 0.6 : 1 }]}
        >
          <AppText style={styles.disconnectText}>{busy ? 'Wait…' : 'Disconnect'}</AppText>
        </Pressable>
      ) : (
        <WalletUiButtonConnect />
      )}
    </View>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    card: { alignItems: 'center', borderRadius: 24, flexDirection: 'row', gap: 14, padding: 18 },
    icon: {
      alignItems: 'center',
      backgroundColor: c.fill,
      borderRadius: 24,
      height: 48,
      justifyContent: 'center',
      width: 48,
    },
    title: { fontSize: 16, fontWeight: '800', lineHeight: 22 },
    note: { color: c.mut, fontSize: 13, lineHeight: 18 },
    disconnect: {
      alignItems: 'center',
      backgroundColor: c.fill,
      borderRadius: 19,
      height: 38,
      justifyContent: 'center',
      paddingHorizontal: 14,
    },
    disconnectText: { color: c.badFg, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  })
