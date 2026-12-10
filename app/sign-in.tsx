import { router } from 'expo-router'
import { AppButton } from '@/components/app-button'
import { useAuth } from '@/components/auth/auth-provider'
import { AppText } from '@/components/app-text'
import { AppView } from '@/components/app-view'
import { AppConfig } from '@/constants/app-config'
import { SafeAreaView } from 'react-native-safe-area-context'
import { View } from 'react-native'
import { Image } from 'expo-image'
import { useEffect, useState } from 'react'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { formatWalletError } from '@/utils/format-error'

export default function SignIn() {
  const { continueAsGuest } = useAuth()
  const { connect } = useMobileWallet()
  const [isSigningIn, setIsSigningIn] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [slow, setSlow] = useState(false)

  // If the wallet never hands control back, explain the most common cause instead of spinning.
  useEffect(() => {
    if (!isSigningIn) return
    const timer = setTimeout(() => setSlow(true), 15_000)
    return () => clearTimeout(timer)
  }, [isSigningIn])

  // Plain Mobile Wallet Adapter authorization: the most widely supported way to connect.
  // Signing happens later, when the user buys, cleans up or verifies a Seeker.
  async function handleConnect() {
    if (isSigningIn) {
      return
    }
    setError(null)
    setSlow(false)
    setIsSigningIn(true)
    try {
      await connect()
      // Enter the app straight away; the connected account is already stored by the wallet library.
      continueAsGuest()
      router.replace('/')
    } catch (err) {
      setError(`Could not connect: ${formatWalletError(err)}`)
    } finally {
      setIsSigningIn(false)
    }
  }

  return (
    <AppView
      style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'stretch',
      }}
    >
      <SafeAreaView
        style={{
          flex: 1,
          justifyContent: 'space-between',
        }}
      >
        {/* Dummy view to push the next view to the center. */}
        <View />
        <View style={{ alignItems: 'center', gap: 16 }}>
          <Image source={require('../assets/images/icon.png')} style={{ width: 128, height: 128 }} />
          <AppText type="title">{AppConfig.name}</AppText>
          <AppText style={{ opacity: 0.7, paddingHorizontal: 32, textAlign: 'center' }}>
            {AppConfig.tagline}. Check any Solana token or wallet for red flags. Connect a wallet when you want to buy.
          </AppText>
        </View>
        <View style={{ gap: 8, marginBottom: 16 }}>
          {error ? (
            <AppText style={{ color: '#d64545', fontSize: 14, marginHorizontal: 24, textAlign: 'center' }}>
              {error}
            </AppText>
          ) : null}
          {isSigningIn && slow ? (
            <AppText style={{ fontSize: 13, marginHorizontal: 24, opacity: 0.75, textAlign: 'center' }}>
              Waiting for your wallet. If it did not come back to TokenLens, set TokenLens battery usage to No
              restrictions in Android settings, then try again.
            </AppText>
          ) : null}
          <AppButton
            variant="filled"
            style={{ marginHorizontal: 16 }}
            disabled={isSigningIn}
            onPress={() => void handleConnect()}
          >
            {isSigningIn ? 'Connecting…' : 'Connect wallet'}
          </AppButton>
          <AppButton
            variant="plain"
            style={{ marginHorizontal: 16 }}
            disabled={isSigningIn}
            onPress={() => {
              continueAsGuest()
              router.replace('/')
            }}
          >
            Continue without a wallet
          </AppButton>
        </View>
      </SafeAreaView>
    </AppView>
  )
}
