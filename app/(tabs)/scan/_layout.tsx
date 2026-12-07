import { Stack } from 'expo-router'
import { WalletUiDropdown } from '@/components/solana/wallet-ui-dropdown'

export default function ScanLayout() {
  return (
    <Stack screenOptions={{ headerTitle: 'TokenLens', headerRight: () => <WalletUiDropdown /> }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="camera" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
      <Stack.Screen name="[address]" options={{ headerTitle: 'Risk report', headerRight: () => null }} />
    </Stack>
  )
}
