import { router } from 'expo-router'
import { AppButton } from '@/components/app-button'
import { useAuth } from '@/components/auth/auth-provider'
import { AppText } from '@/components/app-text'
import { AppView } from '@/components/app-view'
import { AppConfig } from '@/constants/app-config'
import { SafeAreaView } from 'react-native-safe-area-context'
import { View } from 'react-native'
import { Image } from 'expo-image'
import { useState } from 'react'
import { showError } from '@/utils/show-error'

export default function SignIn() {
  const { signIn, continueAsGuest } = useAuth()
  const [isSigningIn, setIsSigningIn] = useState(false)

  // Sign-in goes through the wallet, which can decline or fail the request.
  async function handleSignIn() {
    if (isSigningIn) {
      return
    }
    setIsSigningIn(true)
    try {
      await signIn()
      // We only get here when sign-in succeeded, so it is safe to navigate.
      router.replace('/')
    } catch (error) {
      showError('Could not sign in', error)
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
          <AppButton
            variant="filled"
            style={{ marginHorizontal: 16 }}
            disabled={isSigningIn}
            onPress={() => void handleSignIn()}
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
