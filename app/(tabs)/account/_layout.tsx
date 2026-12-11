import { Stack } from 'expo-router'
import { useHeaderOptions } from '@/constants/header'

export default function Layout() {
  const headerOptions = useHeaderOptions()
  return (
    <Stack screenOptions={headerOptions}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="airdrop" options={{ headerTitle: 'Airdrop' }} />
      <Stack.Screen name="send" options={{ headerTitle: 'Send' }} />
      <Stack.Screen name="receive" options={{ headerTitle: 'Receive' }} />
    </Stack>
  )
}
