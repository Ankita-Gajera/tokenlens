import { formatWalletError } from '@/utils/format-error'
import { showToast } from '@/utils/show-toast'
import { PublicKey } from '@solana/web3.js'
import React, { useState } from 'react'
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native'
import { AppButton } from '@/components/app-button'
import { AppText } from '@/components/app-text'
import { useTransferSol } from '@/components/account/use-transfer-sol'
import { cardSurface, useStyles, useTheme } from '@/components/theme/theme-provider'
import { Font, type ThemeColors } from '@/constants/theme'
import { isSolanaAddress } from '@/lib/parse-scan'

export function AccountFeatureSend({ address }: { address: PublicKey }) {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const transferSol = useTransferSol({ address })
  const [destinationAddress, setDestinationAddress] = useState('')
  const [amount, setAmount] = useState('0.01')
  const value = parseFloat(amount)
  const ready = Number.isFinite(value) && value > 0 && isSolanaAddress(destinationAddress.trim())

  return (
    <View style={{ gap: 18 }}>
      <AppText style={styles.lead}>Send SOL from the connected wallet. Your wallet asks you to approve.</AppText>
      {transferSol.isPending ? (
        <ActivityIndicator color={c.primary} />
      ) : (
        <View style={{ gap: 14 }}>
          <View style={{ gap: 6 }}>
            <AppText style={styles.label}>Amount (SOL)</AppText>
            <TextInput
              accessibilityLabel="Amount in SOL"
              keyboardType="numeric"
              onChangeText={setAmount}
              placeholderTextColor={c.mut}
              style={[cardSurface(c), styles.input]}
              value={amount}
            />
          </View>
          <View style={{ gap: 6 }}>
            <AppText style={styles.label}>Destination address</AppText>
            <TextInput
              accessibilityLabel="Destination address"
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={setDestinationAddress}
              placeholder="Solana wallet address"
              placeholderTextColor={c.mut}
              style={[cardSurface(c), styles.input]}
              value={destinationAddress}
            />
          </View>
          <AppButton
            disabled={!ready}
            onPress={() => {
              transferSol
                .mutateAsync({ amount: value, destination: new PublicKey(destinationAddress.trim()) })
                .then(() => showToast(`Sent ${amount} SOL`))
                .catch((err) => showToast(formatWalletError(err), 'long'))
            }}
            variant="filled"
          >
            Send SOL
          </AppButton>
        </View>
      )}
      {transferSol.isSuccess ? <AppText style={[styles.lead, { color: c.okFg }]}>Sent.</AppText> : null}
      {transferSol.isError ? (
        <AppText style={[styles.lead, { color: c.badFg }]}>{`${transferSol.error.message}`}</AppText>
      ) : null}
    </View>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    lead: { color: c.mut, fontSize: 15, lineHeight: 22 },
    label: { fontSize: 13, fontWeight: '700', lineHeight: 18 },
    input: {
      borderRadius: 18,
      color: c.ink,
      fontFamily: Font[500],
      fontSize: 15,
      minHeight: 54,
      paddingHorizontal: 16,
    },
  })
