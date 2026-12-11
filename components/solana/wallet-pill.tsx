import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { Pressable, StyleSheet, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { cardSurface, useTheme } from '@/components/theme/theme-provider'
import { ellipsify } from '@/utils/ellipsify'
import { WalletUiButtonConnect } from './wallet-ui-button-connect'

/** A round violet mark standing in for the wallet, with a green "connected" dot. */
export function WalletAvatar({ size = 28 }: { size?: number }) {
  const { c } = useTheme()
  return (
    <View style={{ height: size, width: size }}>
      <LinearGradient
        colors={['#8B6CFF', '#5A35F0']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: size / 2, height: size, width: size }}
      />
      <View style={[styles.dot, { backgroundColor: c.ok, borderColor: c.card }]} />
    </View>
  )
}

/** Header control: the connected wallet (opens the Wallet tab), or a Connect button. */
export function WalletPill() {
  const { c } = useTheme()
  const { account } = useMobileWallet()
  if (!account) return <WalletUiButtonConnect />
  const address = account.address.toString()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Connected wallet ${ellipsify(address, 4)}. Open wallet.`}
      onPress={() => router.navigate('/(tabs)/account')}
      style={({ pressed }) => [cardSurface(c), styles.pill, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
    >
      <WalletAvatar />
      <AppText style={styles.label}>{ellipsify(address, 4)}</AppText>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  pill: {
    alignItems: 'center',
    borderRadius: 20,
    flexDirection: 'row',
    gap: 8,
    height: 40,
    paddingLeft: 6,
    paddingRight: 12,
  },
  label: { fontSize: 13, fontWeight: '700', lineHeight: 18 },
  dot: { borderRadius: 5, borderWidth: 2, bottom: -1, height: 10, position: 'absolute', right: -1, width: 10 },
})
