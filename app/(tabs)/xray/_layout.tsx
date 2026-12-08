import { Stack } from 'expo-router'
import { WalletUiDropdown } from '@/components/solana/wallet-ui-dropdown'

export default function XrayLayout() {
  return (
    <Stack screenOptions={{ headerTitle: 'Wallet X-ray', headerRight: () => <WalletUiDropdown /> }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="camera" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
      <Stack.Screen name="[address]" options={{ headerTitle: 'Wallet X-ray', headerRight: () => null }} />
    </Stack>
  )
}
