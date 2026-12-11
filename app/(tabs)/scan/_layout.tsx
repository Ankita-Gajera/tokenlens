import { Stack } from 'expo-router'
import { useHeaderOptions } from '@/constants/header'

export default function ScanLayout() {
  const headerOptions = useHeaderOptions()
  return (
    <Stack screenOptions={headerOptions}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="camera" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
      <Stack.Screen name="[address]" options={{ headerTitle: 'Safety report' }} />
    </Stack>
  )
}
