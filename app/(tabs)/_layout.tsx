import { Tabs } from 'expo-router'
import React from 'react'
import { TabBar } from '@/components/ui/tab-bar'
import { WatchBridge } from '@/components/watch/watch-bridge'

export default function TabLayout() {
  return (
    <>
      <WatchBridge />
      <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
        {/* The index redirects to the scan screen */}
        <Tabs.Screen name="index" />
        <Tabs.Screen name="scan" options={{ title: 'Scan' }} />
        <Tabs.Screen name="xray" options={{ title: 'X-ray' }} />
        <Tabs.Screen name="account" options={{ title: 'Wallet' }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
      </Tabs>
    </>
  )
}
